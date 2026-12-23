/**
 * URL hash share codec powered by `lz-string`.
 *
 * Encodes a puzzle file stem, compact move tuples, and optional scramble
 * boundary count into `#share=<compressed>` for zero-backend sharing.
 *
 * Zero DOM, React, Three.js, Zustand, or i18next dependencies.
 */

import {
  compressToEncodedURIComponent,
  decompressFromEncodedURIComponent,
} from 'lz-string';
import type { TwistMove } from './macroEngine';

export interface SharePayload {
  v: 1;
  /** Puzzle file stem without `.mc4d` extension */
  p: string;
  /** Compact move tuples: `[grip, dir, sliceMask]` */
  m: [number, number, number][];
  /** Optional scramble move count prefix */
  s?: number;
}

export interface DecodedShare {
  puzzleFile: string;
  moves: TwistMove[];
  scrambleCount?: number;
}

const SHARE_MARKER = 'share=';

function stripExtension(puzzleFile: string): string {
  return puzzleFile.endsWith('.mc4d') ? puzzleFile.slice(0, -5) : puzzleFile;
}

function ensureExtension(stem: string): string {
  return stem.endsWith('.mc4d') ? stem : `${stem}.mc4d`;
}

/**
 * Compresses puzzle + moves into a URL hash fragment `#share=<compressed>`.
 */
export function encodeShareHash(
  puzzleFile: string,
  moves: readonly TwistMove[],
  scrambleCount?: number,
): string {
  const payload: SharePayload = {
    v: 1,
    p: stripExtension(puzzleFile),
    m: moves.map((mv) => [mv.grip, mv.dir, mv.sliceMask === 0 ? 1 : mv.sliceMask]),
  };
  if (typeof scrambleCount === 'number' && Number.isInteger(scrambleCount) && scrambleCount > 0) {
    payload.s = scrambleCount;
  }
  const compressed = compressToEncodedURIComponent(JSON.stringify(payload));
  return `#${SHARE_MARKER}${compressed}`;
}

/**
 * Extracts and safely decodes a `#share=...` payload from a hash or full URL.
 * Returns `null` on missing, corrupted, or invalid input (never throws).
 */
export function decodeShareHash(hashOrUrl: string): DecodedShare | null {
  if (typeof hashOrUrl !== 'string' || hashOrUrl.length === 0) {
    return null;
  }

  try {
    const hashIdx = hashOrUrl.indexOf('#');
    const fragment = hashIdx !== -1 ? hashOrUrl.slice(hashIdx + 1) : hashOrUrl;
    const markerIdx = fragment.indexOf(SHARE_MARKER);
    if (markerIdx === -1) return null;

    let compressed = fragment.slice(markerIdx + SHARE_MARKER.length);
    const ampIdx = compressed.indexOf('&');
    if (ampIdx !== -1) compressed = compressed.slice(0, ampIdx);
    compressed = compressed.trim();
    if (compressed.length === 0) return null;

    const json = decompressFromEncodedURIComponent(compressed);
    if (!json) return null;

    const parsed: unknown = JSON.parse(json);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return null;
    }

    const obj = parsed as Record<string, unknown>;
    if (obj.v !== 1) return null;
    if (typeof obj.p !== 'string') return null;
    const stem = obj.p.trim();
    if (stem.length === 0 || stem.includes('/') || stem.includes('\\') || stem.includes('..')) {
      return null;
    }
    if (!Array.isArray(obj.m)) return null;

    const moves: TwistMove[] = new Array(obj.m.length);
    for (let i = 0; i < obj.m.length; i++) {
      const tuple = obj.m[i];
      if (!Array.isArray(tuple) || tuple.length !== 3) return null;
      const [grip, dir, sliceMask] = tuple as unknown[];
      if (
        typeof grip !== 'number' ||
        typeof dir !== 'number' ||
        typeof sliceMask !== 'number' ||
        !Number.isInteger(grip) ||
        !Number.isInteger(dir) ||
        !Number.isInteger(sliceMask) ||
        grip < 0 ||
        dir === 0 ||
        sliceMask < 0
      ) {
        return null;
      }
      moves[i] = { grip, dir, sliceMask: sliceMask === 0 ? 1 : sliceMask };
    }

    let scrambleCount: number | undefined;
    if (obj.s !== undefined) {
      if (typeof obj.s !== 'number' || !Number.isInteger(obj.s) || obj.s < 0) {
        return null;
      }
      scrambleCount = obj.s;
    }

    return {
      puzzleFile: ensureExtension(stem),
      moves,
      ...(scrambleCount !== undefined ? { scrambleCount } : {}),
    };
  } catch {
    return null;
  }
}

/**
 * Builds a complete shareable URL by replacing any existing hash on `baseUrl`.
 */
export function buildShareUrl(
  baseUrl: string,
  puzzleFile: string,
  moves: readonly TwistMove[],
  scrambleCount?: number,
): string {
  const hashIdx = baseUrl.indexOf('#');
  const cleanBase = hashIdx !== -1 ? baseUrl.slice(0, hashIdx) : baseUrl;
  return `${cleanBase}${encodeShareHash(puzzleFile, moves, scrambleCount)}`;
}
