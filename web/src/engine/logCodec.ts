/**
 * MagicCube4D `.log` file encoder and parser.
 *
 * Compatible with classic MC4D log format:
 *   MagicCube4D 3 0 <schlafli> <length>
 *   # Comment
 *   *
 *   <grip>,<dir>,<sliceMask> ...
 *   .
 *
 * Zero DOM, React, Three.js, Zustand, or i18next dependencies.
 */

import type { TwistMove } from './macroEngine';
import type { PuzzleIndexEntry } from './mc4dLoader';
import type { PuzzleDef } from './puzzleDef';

export interface ParsedMc4dLog {
  ok: boolean;
  puzzleFile: string | null;
  schlafli: string | null;
  length: number | null;
  moves: TwistMove[];
  scrambleCount?: number;
  warnings: string[];
  error?: string;
}

const MOVES_PER_LINE = 10;
const MOVE_TOKEN_RE = /^(\d+),(-?\d+),(-?\d+)$/;

/**
 * Exports a move sequence as a standard MagicCube4D `.log` string.
 */
export function exportMc4dLog(
  def: PuzzleDef,
  moves: readonly TwistMove[],
  scrambleCount?: number,
): string {
  const lines: string[] = [
    `MagicCube4D 3 0 ${def.schlafli} ${def.edgeLength}`,
    '# Exported by HyperCube4D Web',
    '*',
  ];

  const hasBoundary =
    typeof scrambleCount === 'number' &&
    Number.isInteger(scrambleCount) &&
    scrambleCount > 0 &&
    scrambleCount <= moves.length;

  const tokens: string[] = [];
  for (let i = 0; i < moves.length; i++) {
    const m = moves[i];
    const mask = m.sliceMask === 0 ? 1 : m.sliceMask;
    tokens.push(`${m.grip},${m.dir},${mask}`);
    if (hasBoundary && i + 1 === scrambleCount) {
      tokens.push('m|');
    }
  }

  if (tokens.length === 0) {
    lines.push('.');
  } else {
    for (let i = 0; i < tokens.length; i += MOVES_PER_LINE) {
      const chunk = tokens.slice(i, i + MOVES_PER_LINE).join(' ');
      if (i + MOVES_PER_LINE >= tokens.length) {
        lines.push(`${chunk}.`);
      } else {
        lines.push(chunk);
      }
    }
  }

  return `${lines.join('\n')}\n`;
}

/**
 * Parses a classic MagicCube4D `.log` text into structured puzzle & move data.
 */
export function parseMc4dLog(
  text: string,
  puzzleIndex: readonly PuzzleIndexEntry[],
): ParsedMc4dLog {
  const warnings: string[] = [];
  if (typeof text !== 'string' || text.trim().length === 0) {
    return {
      ok: false,
      puzzleFile: null,
      schlafli: null,
      length: null,
      moves: [],
      warnings,
      error: 'Empty log input',
    };
  }

  const normalized = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const rawLines = normalized.split('\n');

  // Find header line (first non-empty, non-comment line).
  let headerIdx = -1;
  let headerTokens: string[] = [];
  for (let i = 0; i < rawLines.length; i++) {
    const trimmed = rawLines[i].trim();
    if (trimmed.length === 0 || trimmed.startsWith('#')) continue;
    headerIdx = i;
    headerTokens = trimmed.split(/\s+/);
    break;
  }

  if (headerIdx === -1 || headerTokens[0] !== 'MagicCube4D' || headerTokens.length < 5) {
    return {
      ok: false,
      puzzleFile: null,
      schlafli: null,
      length: null,
      moves: [],
      warnings,
      error: 'Invalid or missing MagicCube4D header',
    };
  }

  const schlafli = headerTokens[3];
  const length = Number(headerTokens[4]);
  if (!schlafli || !Number.isFinite(length) || length <= 0) {
    return {
      ok: false,
      puzzleFile: null,
      schlafli: schlafli || null,
      length: Number.isFinite(length) ? length : null,
      moves: [],
      warnings,
      error: `Invalid puzzle specification in header: ${headerTokens.slice(3, 5).join(' ')}`,
    };
  }

  const matched = puzzleIndex.find(
    (entry) => entry.schlafli === schlafli && entry.length === length,
  );
  if (!matched) {
    return {
      ok: false,
      puzzleFile: null,
      schlafli,
      length,
      moves: [],
      warnings,
      error: `Unsupported or unknown puzzle: ${schlafli} (length ${length})`,
    };
  }

  // Extract body lines, preferring lines after the `*` marker if present.
  const afterHeader = rawLines.slice(headerIdx + 1);
  let starIdx = -1;
  for (let i = 0; i < afterHeader.length; i++) {
    const trimmed = afterHeader[i].trim();
    if (trimmed === '*' || trimmed.startsWith('* ')) {
      starIdx = i;
      break;
    }
  }

  let bodyLines: string[];
  if (starIdx !== -1) {
    const starLine = afterHeader[starIdx].trim();
    const restOfStar = starLine.slice(1).trim();
    bodyLines = restOfStar
      ? [restOfStar, ...afterHeader.slice(starIdx + 1)]
      : afterHeader.slice(starIdx + 1);
  } else {
    warnings.push('Missing "*" state/history separator; parsing moves directly after header');
    bodyLines = afterHeader;
  }

  const moves: TwistMove[] = [];
  let scrambleCount: number | undefined;
  let reachedEnd = false;

  for (let li = 0; li < bodyLines.length && !reachedEnd; li++) {
    let line = bodyLines[li];
    const commentPos = line.indexOf('#');
    if (commentPos !== -1) line = line.slice(0, commentPos);
    const trimmed = line.trim();
    if (trimmed.length === 0) continue;

    const tokens = trimmed.split(/\s+/);
    for (let ti = 0; ti < tokens.length; ti++) {
      let tok = tokens[ti];
      if (!tok) continue;

      if (tok === '.') {
        reachedEnd = true;
        break;
      }

      let endsWithDot = false;
      if (tok.endsWith('.')) {
        endsWithDot = true;
        tok = tok.slice(0, -1);
      }

      if (tok.length === 0) {
        if (endsWithDot) {
          reachedEnd = true;
          break;
        }
        continue;
      }

      if (tok === 'c') {
        // Current history cursor marker in classic MC4D logs.
        if (endsWithDot) {
          reachedEnd = true;
          break;
        }
        continue;
      }

      if (tok.startsWith('m')) {
        if (tok === 'm|' && scrambleCount === undefined) {
          scrambleCount = moves.length;
        }
        if (endsWithDot) {
          reachedEnd = true;
          break;
        }
        continue;
      }

      const match = MOVE_TOKEN_RE.exec(tok);
      if (!match) {
        warnings.push(`Ignored unrecognized token "${tok}"`);
        if (endsWithDot) {
          reachedEnd = true;
          break;
        }
        continue;
      }

      const grip = Number(match[1]);
      const dir = Number(match[2]);
      const rawMask = Number(match[3]);
      if (dir === 0) {
        warnings.push(`Ignored zero-direction move "${tok}"`);
      } else {
        moves.push({
          grip,
          dir,
          sliceMask: rawMask === 0 ? 1 : rawMask,
        });
      }

      if (endsWithDot) {
        reachedEnd = true;
        break;
      }
    }
  }

  return {
    ok: true,
    puzzleFile: matched.file,
    schlafli,
    length,
    moves,
    ...(scrambleCount !== undefined ? { scrambleCount } : {}),
    warnings,
  };
}
