import { describe, expect, it } from 'vitest';
import { handleApiRequest, type D1LikeDatabase, type D1LikePreparedStatement } from '../index';

interface StoredRow {
  id: string;
  edit_token_hash: string;
  puzzle_file: string;
  move_count: number;
  is_solved: number;
  payload: string;
  created_at: number;
  updated_at: number;
}

function createInMemoryD1(): D1LikeDatabase {
  const rows = new Map<string, StoredRow>();

  return {
    prepare(query: string): D1LikePreparedStatement {
      let args: unknown[] = [];
      const stmt: D1LikePreparedStatement = {
        bind(...values: unknown[]) {
          args = values;
          return stmt;
        },
        async first<T = Record<string, unknown>>() {
          const normalized = query.replace(/\s+/g, ' ').trim();
          if (normalized.startsWith('SELECT id, puzzle_file, move_count')) {
            const id = String(args[0]);
            const row = rows.get(id);
            if (!row) return null;
            return {
              id: row.id,
              puzzle_file: row.puzzle_file,
              move_count: row.move_count,
              is_solved: row.is_solved,
              payload: row.payload,
              created_at: row.created_at,
              updated_at: row.updated_at,
            } as T;
          }
          if (normalized.startsWith('SELECT id, edit_token_hash FROM saves WHERE id = ?')) {
            const id = String(args[0]);
            const row = rows.get(id);
            if (!row) return null;
            return {
              id: row.id,
              edit_token_hash: row.edit_token_hash,
            } as T;
          }
          throw new Error(`Unsupported query in mock D1 first(): ${normalized}`);
        },
        async run() {
          const normalized = query.replace(/\s+/g, ' ').trim();
          if (normalized.startsWith('INSERT INTO saves')) {
            const [
              id,
              edit_token_hash,
              puzzle_file,
              move_count,
              is_solved,
              payload,
              created_at,
              updated_at,
            ] = args;
            rows.set(String(id), {
              id: String(id),
              edit_token_hash: String(edit_token_hash),
              puzzle_file: String(puzzle_file),
              move_count: Number(move_count),
              is_solved: Number(is_solved),
              payload: String(payload),
              created_at: Number(created_at),
              updated_at: Number(updated_at),
            });
            return { success: true };
          }
          if (normalized.startsWith('UPDATE saves')) {
            const [puzzle_file, move_count, is_solved, payload, updated_at, id] = args;
            const existing = rows.get(String(id));
            if (!existing) return { success: false };
            rows.set(String(id), {
              ...existing,
              puzzle_file: String(puzzle_file),
              move_count: Number(move_count),
              is_solved: Number(is_solved),
              payload: String(payload),
              updated_at: Number(updated_at),
            });
            return { success: true };
          }
          throw new Error(`Unsupported query in mock D1 run(): ${normalized}`);
        },
      };
      return stmt;
    },
  };
}

function makeRequest(path: string, init: RequestInit = {}): Request {
  return new Request(`https://cube.clothpath.com${path}`, init);
}

describe('Cloudflare Worker saves API', () => {
  it('POST /api/saves creates a save and GET /api/saves/:id returns it without edit_token_hash', async () => {
    const db = createInMemoryD1();
    const payload = {
      version: 1,
      puzzleFile: '4-3-3_3.mc4d',
      state: { stickers: [0, 1, 2], history: [], historyIndex: 0 },
      scrambleMode: 'full',
      elapsedMs: 1234,
      hasActiveFullScramble: true,
    };

    const createRes = await handleApiRequest(
      makeRequest('/api/saves', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          puzzleFile: '4-3-3_3.mc4d',
          moveCount: 15,
          isSolved: false,
          payload,
        }),
      }),
      db,
    );

    expect(createRes.status).toBe(201);
    expect(createRes.headers.get('Cache-Control')).toBe('no-store');
    const created = (await createRes.json()) as {
      id: string;
      editToken: string;
      puzzleFile: string;
      moveCount: number;
      isSolved: boolean;
      createdAt: number;
      updatedAt: number;
    };
    expect(created.id).toMatch(/^[a-zA-Z0-9]{12}$/);
    expect(created.editToken).toMatch(/^[a-f0-9]{32}$/);
    expect(created.puzzleFile).toBe('4-3-3_3.mc4d');
    expect(created.moveCount).toBe(15);
    expect(created.isSolved).toBe(false);

    const getRes = await handleApiRequest(makeRequest(`/api/saves/${created.id}`), db);
    expect(getRes.status).toBe(200);
    expect(getRes.headers.get('Cache-Control')).toBe('no-store');
    const fetched = (await getRes.json()) as Record<string, unknown>;
    expect(fetched.id).toBe(created.id);
    expect(fetched.puzzleFile).toBe('4-3-3_3.mc4d');
    expect(fetched.moveCount).toBe(15);
    expect(fetched.isSolved).toBe(false);
    expect(fetched.payload).toEqual(payload);
    expect('edit_token_hash' in fetched).toBe(false);
    expect('editToken' in fetched).toBe(false);
  });

  it('PUT /api/saves/:id and POST /api/saves/:id/sync update saves with valid token', async () => {
    const db = createInMemoryD1();
    const createRes = await handleApiRequest(
      makeRequest('/api/saves', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          puzzleFile: '4-3-3_2.mc4d',
          moveCount: 2,
          isSolved: false,
          payload: { version: 1, step: 2 },
        }),
      }),
      db,
    );
    const created = (await createRes.json()) as { id: string; editToken: string };

    // PUT via X-Edit-Token header
    const putRes = await handleApiRequest(
      makeRequest(`/api/saves/${created.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'X-Edit-Token': created.editToken,
        },
        body: JSON.stringify({
          puzzleFile: '4-3-3_2.mc4d',
          moveCount: 7,
          isSolved: false,
          payload: { version: 1, step: 7 },
        }),
      }),
      db,
    );
    expect(putRes.status).toBe(200);
    expect(putRes.headers.get('Cache-Control')).toBe('no-store');
    const putBody = (await putRes.json()) as {
      id: string;
      moveCount: number;
      isSolved: boolean;
      updatedAt: number;
    };
    expect(putBody.id).toBe(created.id);
    expect(putBody.moveCount).toBe(7);
    expect(putBody.isSolved).toBe(false);

    // POST /sync via body.editToken (sendBeacon)
    const syncRes = await handleApiRequest(
      makeRequest(`/api/saves/${created.id}/sync`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          editToken: created.editToken,
          puzzleFile: '4-3-3_2.mc4d',
          moveCount: 12,
          isSolved: true,
          payload: { version: 1, step: 12 },
        }),
      }),
      db,
    );
    expect(syncRes.status).toBe(200);
    const syncBody = (await syncRes.json()) as {
      id: string;
      moveCount: number;
      isSolved: boolean;
    };
    expect(syncBody.moveCount).toBe(12);
    expect(syncBody.isSolved).toBe(true);

    const verifyRes = await handleApiRequest(makeRequest(`/api/saves/${created.id}`), db);
    const verified = (await verifyRes.json()) as {
      moveCount: number;
      isSolved: boolean;
      payload: { step: number };
    };
    expect(verified.moveCount).toBe(12);
    expect(verified.isSolved).toBe(true);
    expect(verified.payload.step).toBe(12);
  });

  it('rejects missing or wrong editToken with 403', async () => {
    const db = createInMemoryD1();
    const createRes = await handleApiRequest(
      makeRequest('/api/saves', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          puzzleFile: '4-3-3_3.mc4d',
          moveCount: 1,
          isSolved: false,
          payload: { ok: true },
        }),
      }),
      db,
    );
    const created = (await createRes.json()) as { id: string; editToken: string };

    const noTokenRes = await handleApiRequest(
      makeRequest(`/api/saves/${created.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          puzzleFile: '4-3-3_3.mc4d',
          moveCount: 5,
          isSolved: false,
          payload: { ok: true },
        }),
      }),
      db,
    );
    expect(noTokenRes.status).toBe(403);
    expect(await noTokenRes.json()).toEqual({ error: 'forbidden' });

    const wrongTokenRes = await handleApiRequest(
      makeRequest(`/api/saves/${created.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'X-Edit-Token': '0'.repeat(32),
        },
        body: JSON.stringify({
          puzzleFile: '4-3-3_3.mc4d',
          moveCount: 5,
          isSolved: false,
          payload: { ok: true },
        }),
      }),
      db,
    );
    expect(wrongTokenRes.status).toBe(403);
    expect(await wrongTokenRes.json()).toEqual({ error: 'forbidden' });

    // Body token is NOT accepted on PUT (only POST /sync)
    const putBodyTokenRes = await handleApiRequest(
      makeRequest(`/api/saves/${created.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          editToken: created.editToken,
          puzzleFile: '4-3-3_3.mc4d',
          moveCount: 5,
          isSolved: false,
          payload: { ok: true },
        }),
      }),
      db,
    );
    expect(putBodyTokenRes.status).toBe(403);
  });

  it('returns 404 for missing saves and unknown /api/* routes', async () => {
    const db = createInMemoryD1();

    const missingGet = await handleApiRequest(makeRequest('/api/saves/doesNotExist1'), db);
    expect(missingGet.status).toBe(404);
    expect(missingGet.headers.get('Cache-Control')).toBe('no-store');
    expect(await missingGet.json()).toEqual({ error: 'not_found' });

    const missingPut = await handleApiRequest(
      makeRequest('/api/saves/doesNotExist1', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'X-Edit-Token': 'abc123' },
        body: JSON.stringify({
          puzzleFile: '4-3-3_3.mc4d',
          moveCount: 0,
          isSolved: true,
          payload: {},
        }),
      }),
      db,
    );
    expect(missingPut.status).toBe(404);

    const unknownPath = await handleApiRequest(makeRequest('/api/unknown'), db);
    expect(unknownPath.status).toBe(404);
    expect(unknownPath.headers.get('Cache-Control')).toBe('no-store');
    expect(await unknownPath.json()).toEqual({ error: 'not_found' });
  });

  it('returns 400 for invalid puzzleFile or body fields', async () => {
    const db = createInMemoryD1();

    const badPuzzle = await handleApiRequest(
      makeRequest('/api/saves', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          puzzleFile: '../evil.exe',
          moveCount: 0,
          isSolved: false,
          payload: {},
        }),
      }),
      db,
    );
    expect(badPuzzle.status).toBe(400);

    const badMoves = await handleApiRequest(
      makeRequest('/api/saves', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          puzzleFile: '4-3-3_3.mc4d',
          moveCount: -1,
          isSolved: false,
          payload: {},
        }),
      }),
      db,
    );
    expect(badMoves.status).toBe(400);

    const badSolved = await handleApiRequest(
      makeRequest('/api/saves', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          puzzleFile: '4-3-3_3.mc4d',
          moveCount: 0,
          isSolved: 'yes',
          payload: {},
        }),
      }),
      db,
    );
    expect(badSolved.status).toBe(400);
  });

  it('returns 413 for oversized payloads on POST and PUT', async () => {
    const db = createInMemoryD1();
    const bigString = 'x'.repeat(257 * 1024);

    const postRes = await handleApiRequest(
      makeRequest('/api/saves', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          puzzleFile: '4-3-3_3.mc4d',
          moveCount: 1,
          isSolved: false,
          payload: { blob: bigString },
        }),
      }),
      db,
    );
    expect(postRes.status).toBe(413);
    expect(await postRes.json()).toEqual({ error: 'payload_too_large' });

    const createRes = await handleApiRequest(
      makeRequest('/api/saves', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          puzzleFile: '4-3-3_3.mc4d',
          moveCount: 1,
          isSolved: false,
          payload: { ok: true },
        }),
      }),
      db,
    );
    const created = (await createRes.json()) as { id: string; editToken: string };

    const putRes = await handleApiRequest(
      makeRequest(`/api/saves/${created.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'X-Edit-Token': created.editToken,
        },
        body: JSON.stringify({
          puzzleFile: '4-3-3_3.mc4d',
          moveCount: 2,
          isSolved: false,
          payload: { blob: bigString },
        }),
      }),
      db,
    );
    expect(putRes.status).toBe(413);
    expect(await putRes.json()).toEqual({ error: 'payload_too_large' });
  });
});
