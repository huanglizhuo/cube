/**
 * Client for HyperCube4D Cloudflare Worker + D1 cloud saves,
 * plus local IndexedDB credential storage and `/s/<id>` URL helpers.
 */
import type { SerializedPuzzleState } from '../engine';
import { kvGet, kvKeys, kvSet, type ScrambleMode } from './db';

export interface CloudSavePayload {
  version: 1;
  puzzleFile: string;
  state: SerializedPuzzleState;
  scrambleMode: ScrambleMode;
  elapsedMs: number;
  hasActiveFullScramble: boolean;
}

export interface CloudSaveCreateInput {
  puzzleFile: string;
  moveCount: number;
  isSolved: boolean;
  payload: CloudSavePayload;
}

export interface CloudSaveCreateResponse {
  id: string;
  editToken: string;
  puzzleFile: string;
  moveCount: number;
  isSolved: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface CloudSaveRecord {
  id: string;
  puzzleFile: string;
  moveCount: number;
  isSolved: boolean;
  payload: CloudSavePayload;
  createdAt: number;
  updatedAt: number;
}

export interface CloudSaveUpdateInput {
  id: string;
  editToken: string;
  puzzleFile: string;
  moveCount: number;
  isSolved: boolean;
  payload: CloudSavePayload;
}

export interface CloudSaveUpdateResponse {
  id: string;
  updatedAt: number;
  moveCount: number;
  isSolved: boolean;
}

export interface CloudSaveCredential {
  id: string;
  editToken: string;
  puzzleFile: string;
  updatedAt: number;
}

export interface ParsedCloudSaveLocation {
  id: string;
  editToken?: string;
}

export class CloudSaveApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code?: string,
  ) {
    super(message);
    this.name = 'CloudSaveApiError';
  }
}

const KEY_CLOUD_CRED_PREFIX = 'hc4d:cloud-cred:';
const CLOUD_PATH_REGEX = /^\/s\/([a-zA-Z0-9_-]{6,64})\/?$/;

export function parseCloudSaveLocation(
  pathname: string,
  hash = '',
): ParsedCloudSaveLocation | null {
  const match = pathname.match(CLOUD_PATH_REGEX);
  if (!match) return null;

  const id = match[1];
  const rawHash = hash.startsWith('#') ? hash.slice(1) : hash;
  let editToken: string | undefined;

  if (rawHash) {
    const params = new URLSearchParams(rawHash);
    const token = params.get('edit')?.trim();
    if (token) {
      editToken = token;
    }
  }

  return editToken ? { id, editToken } : { id };
}

export function buildCloudSaveUrl(
  origin: string,
  id: string,
  editToken?: string,
): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  const base = `${cleanOrigin}/s/${encodeURIComponent(id)}`;
  if (!editToken) return base;
  return `${base}#edit=${encodeURIComponent(editToken)}`;
}

export async function saveCloudCredential(
  id: string,
  editToken: string,
  puzzleFile: string,
): Promise<void> {
  const rec: CloudSaveCredential = {
    id,
    editToken,
    puzzleFile,
    updatedAt: Date.now(),
  };
  await kvSet(`${KEY_CLOUD_CRED_PREFIX}${id}`, rec);
}

export async function getCloudCredential(
  id: string,
): Promise<CloudSaveCredential | null> {
  const rec = await kvGet<CloudSaveCredential>(`${KEY_CLOUD_CRED_PREFIX}${id}`);
  if (!rec || typeof rec.editToken !== 'string' || !rec.editToken) return null;
  return rec;
}

export async function getLatestCloudSaveForPuzzle(
  puzzleFile: string,
): Promise<CloudSaveCredential | null> {
  const allKeys = await kvKeys();
  let latest: CloudSaveCredential | null = null;
  for (const key of allKeys) {
    if (!key.startsWith(KEY_CLOUD_CRED_PREFIX)) continue;
    const rec = await kvGet<CloudSaveCredential>(key);
    if (!rec || rec.puzzleFile !== puzzleFile || !rec.editToken) continue;
    if (!latest || rec.updatedAt > latest.updatedAt) {
      latest = rec;
    }
  }
  return latest;
}

async function parseErrorResponse(resp: Response): Promise<CloudSaveApiError> {
  let code: string | undefined;
  try {
    const body = (await resp.json()) as { error?: unknown };
    if (typeof body?.error === 'string') code = body.error;
  } catch {
    // ignore JSON parse failure
  }
  return new CloudSaveApiError(
    code ? `Cloud save error (${resp.status}: ${code})` : `Cloud save error (${resp.status})`,
    resp.status,
    code,
  );
}

export async function createCloudSave(
  input: CloudSaveCreateInput,
): Promise<CloudSaveCreateResponse> {
  const resp = await fetch('/api/saves', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (!resp.ok) {
    throw await parseErrorResponse(resp);
  }
  return (await resp.json()) as CloudSaveCreateResponse;
}

export async function fetchCloudSave(id: string): Promise<CloudSaveRecord> {
  const resp = await fetch(`/api/saves/${encodeURIComponent(id)}`, {
    method: 'GET',
    cache: 'no-store',
  });
  if (!resp.ok) {
    throw await parseErrorResponse(resp);
  }
  return (await resp.json()) as CloudSaveRecord;
}

export async function updateCloudSave(
  input: CloudSaveUpdateInput,
): Promise<CloudSaveUpdateResponse> {
  const resp = await fetch(`/api/saves/${encodeURIComponent(input.id)}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      'X-Edit-Token': input.editToken,
    },
    body: JSON.stringify({
      puzzleFile: input.puzzleFile,
      moveCount: input.moveCount,
      isSolved: input.isSolved,
      payload: input.payload,
    }),
  });
  if (!resp.ok) {
    throw await parseErrorResponse(resp);
  }
  return (await resp.json()) as CloudSaveUpdateResponse;
}

export function beaconSyncCloudSave(input: CloudSaveUpdateInput): boolean {
  if (typeof navigator === 'undefined' || typeof navigator.sendBeacon !== 'function') {
    return false;
  }
  try {
    const body = JSON.stringify({
      editToken: input.editToken,
      puzzleFile: input.puzzleFile,
      moveCount: input.moveCount,
      isSolved: input.isSolved,
      payload: input.payload,
    });
    const blob = new Blob([body], { type: 'application/json' });
    return navigator.sendBeacon(`/api/saves/${encodeURIComponent(input.id)}/sync`, blob);
  } catch {
    return false;
  }
}
