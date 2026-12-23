/**
 * Cloudflare Worker API for HyperCube4D cloud saves (D1-backed).
 */

export interface D1LikePreparedStatement {
  bind(...values: unknown[]): D1LikePreparedStatement;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  run(): Promise<{ success: boolean }>;
}

export interface D1LikeDatabase {
  prepare(query: string): D1LikePreparedStatement;
}

export interface WorkerEnv {
  SAVES_DB: D1LikeDatabase;
}

interface SaveRow {
  id: string;
  edit_token_hash: string;
  puzzle_file: string;
  move_count: number;
  is_solved: number;
  payload: string;
  created_at: number;
  updated_at: number;
}

const MAX_PAYLOAD_BYTES = 256 * 1024;
const ID_LENGTH = 12;
const ID_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
const ID_REGEX = /^[a-zA-Z0-9_-]{6,64}$/;
const PUZZLE_FILE_REGEX = /^[a-z0-9_-]+\.mc4d$/i;

const textEncoder = new TextEncoder();

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

function generateRandomId(length = ID_LENGTH): string {
  const chars: string[] = [];
  const alphabetLen = ID_ALPHABET.length; // 62
  const maxUnbiased = Math.floor(256 / alphabetLen) * alphabetLen; // 248
  const buf = new Uint8Array(length * 2);

  while (chars.length < length) {
    crypto.getRandomValues(buf);
    for (let i = 0; i < buf.length && chars.length < length; i++) {
      const byte = buf[i];
      if (byte < maxUnbiased) {
        chars.push(ID_ALPHABET[byte % alphabetLen]);
      }
    }
  }
  return chars.join('');
}

function generateEditToken(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return bytesToHex(bytes);
}

function bytesToHex(bytes: Uint8Array): string {
  let hex = '';
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', textEncoder.encode(value));
  return bytesToHex(new Uint8Array(digest));
}

function constantTimeEqual(a: string, b: string): boolean {
  const ab = textEncoder.encode(a);
  const bb = textEncoder.encode(b);
  if (ab.length !== bb.length) return false;
  let diff = 0;
  for (let i = 0; i < ab.length; i++) {
    diff |= ab[i] ^ bb[i];
  }
  return diff === 0;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

interface ValidatedSaveBody {
  puzzleFile: string;
  payloadJson: string;
  moveCount: number;
  isSolved: boolean;
  editToken?: string;
}

type ParseBodyResult =
  | { ok: true; data: ValidatedSaveBody }
  | { ok: false; status: number; error: string };

function validateSaveBody(raw: unknown): ParseBodyResult {
  if (!isPlainObject(raw)) {
    return { ok: false, status: 400, error: 'invalid_body' };
  }

  const { puzzleFile, payload, moveCount, isSolved, editToken } = raw;

  if (typeof puzzleFile !== 'string' || !PUZZLE_FILE_REGEX.test(puzzleFile)) {
    return { ok: false, status: 400, error: 'invalid_puzzle_file' };
  }
  if (!isPlainObject(payload)) {
    return { ok: false, status: 400, error: 'invalid_payload' };
  }
  if (typeof moveCount !== 'number' || !Number.isInteger(moveCount) || moveCount < 0) {
    return { ok: false, status: 400, error: 'invalid_move_count' };
  }
  if (typeof isSolved !== 'boolean') {
    return { ok: false, status: 400, error: 'invalid_is_solved' };
  }

  const payloadJson = JSON.stringify(payload);
  if (textEncoder.encode(payloadJson).byteLength > MAX_PAYLOAD_BYTES) {
    return { ok: false, status: 413, error: 'payload_too_large' };
  }

  return {
    ok: true,
    data: {
      puzzleFile,
      payloadJson,
      moveCount,
      isSolved,
      editToken: typeof editToken === 'string' ? editToken : undefined,
    },
  };
}

async function readJsonBody(request: Request): Promise<unknown | null> {
  try {
    const text = await request.text();
    if (!text) return null;
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

async function handleCreateSave(request: Request, db: D1LikeDatabase): Promise<Response> {
  const raw = await readJsonBody(request);
  const parsed = validateSaveBody(raw);
  if (!parsed.ok) {
    return jsonResponse({ error: parsed.error }, parsed.status);
  }

  const { puzzleFile, payloadJson, moveCount, isSolved } = parsed.data;
  const id = generateRandomId();
  const editToken = generateEditToken();
  const editTokenHash = await sha256Hex(editToken);
  const now = Date.now();

  await db
    .prepare(
      `INSERT INTO saves (id, edit_token_hash, puzzle_file, move_count, is_solved, payload, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(id, editTokenHash, puzzleFile, moveCount, isSolved ? 1 : 0, payloadJson, now, now)
    .run();

  return jsonResponse(
    {
      id,
      editToken,
      puzzleFile,
      moveCount,
      isSolved,
      createdAt: now,
      updatedAt: now,
    },
    201,
  );
}

async function handleGetSave(id: string, db: D1LikeDatabase): Promise<Response> {
  if (!ID_REGEX.test(id)) {
    return jsonResponse({ error: 'invalid_id' }, 400);
  }

  const row = await db
    .prepare(
      `SELECT id, puzzle_file, move_count, is_solved, payload, created_at, updated_at
       FROM saves
       WHERE id = ?`,
    )
    .bind(id)
    .first<Omit<SaveRow, 'edit_token_hash'>>();

  if (!row) {
    return jsonResponse({ error: 'not_found' }, 404);
  }

  let payload: unknown = {};
  try {
    payload = JSON.parse(row.payload) as unknown;
  } catch {
    payload = {};
  }

  return jsonResponse({
    id: row.id,
    puzzleFile: row.puzzle_file,
    moveCount: row.move_count,
    isSolved: row.is_solved === 1,
    payload,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  });
}

async function handleUpdateSave(
  id: string,
  request: Request,
  db: D1LikeDatabase,
  allowBodyToken: boolean,
): Promise<Response> {
  if (!ID_REGEX.test(id)) {
    return jsonResponse({ error: 'invalid_id' }, 400);
  }

  const raw = await readJsonBody(request);
  const headerToken = request.headers.get('X-Edit-Token')?.trim() ?? '';
  const bodyToken =
    allowBodyToken && isPlainObject(raw) && typeof raw.editToken === 'string'
      ? raw.editToken.trim()
      : '';
  const editToken = headerToken || bodyToken;

  if (!editToken) {
    return jsonResponse({ error: 'forbidden' }, 403);
  }

  const existing = await db
    .prepare(`SELECT id, edit_token_hash FROM saves WHERE id = ?`)
    .bind(id)
    .first<Pick<SaveRow, 'id' | 'edit_token_hash'>>();

  if (!existing) {
    return jsonResponse({ error: 'not_found' }, 404);
  }

  const providedHash = await sha256Hex(editToken);
  if (!constantTimeEqual(providedHash, existing.edit_token_hash)) {
    return jsonResponse({ error: 'forbidden' }, 403);
  }

  const parsed = validateSaveBody(raw);
  if (!parsed.ok) {
    return jsonResponse({ error: parsed.error }, parsed.status);
  }

  const { puzzleFile, payloadJson, moveCount, isSolved } = parsed.data;
  const updatedAt = Date.now();

  await db
    .prepare(
      `UPDATE saves
       SET puzzle_file = ?, move_count = ?, is_solved = ?, payload = ?, updated_at = ?
       WHERE id = ?`,
    )
    .bind(puzzleFile, moveCount, isSolved ? 1 : 0, payloadJson, updatedAt, id)
    .run();

  return jsonResponse({
    id,
    updatedAt,
    moveCount,
    isSolved,
  });
}

export async function handleApiRequest(
  request: Request,
  db: D1LikeDatabase,
): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method.toUpperCase();

  if (path === '/api/saves' && method === 'POST') {
    return handleCreateSave(request, db);
  }

  const syncMatch = path.match(/^\/api\/saves\/([^/]+)\/sync$/);
  if (syncMatch && method === 'POST') {
    return handleUpdateSave(decodeURIComponent(syncMatch[1]), request, db, true);
  }

  const itemMatch = path.match(/^\/api\/saves\/([^/]+)$/);
  if (itemMatch) {
    const id = decodeURIComponent(itemMatch[1]);
    if (method === 'GET') {
      return handleGetSave(id, db);
    }
    if (method === 'PUT') {
      return handleUpdateSave(id, request, db, false);
    }
  }

  return jsonResponse({ error: 'not_found' }, 404);
}

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    return handleApiRequest(request, env.SAVES_DB);
  },
};
