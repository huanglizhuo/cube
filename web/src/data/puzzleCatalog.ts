export type PuzzleFamilyId = 'hypercube' | 'simplex' | 'duoprism' | 'prism_120';

export interface PuzzleIndexEntry {
  file: string;
  schlafli: string;
  length: number;
  name: string;
  faces: number;
  stickers: number;
  cubies: number;
}

export interface PuzzleCatalogEntry extends PuzzleIndexEntry {
  family: PuzzleFamilyId;
  badgeKey?: 'starter2x4' | 'classic3x4' | 'heavy';
}

export const FAMILY_ORDER: readonly PuzzleFamilyId[] = [
  'hypercube',
  'simplex',
  'duoprism',
  'prism_120',
];

export function classifyPuzzleFamily(entry: PuzzleIndexEntry): PuzzleFamilyId {
  if (entry.schlafli === '{4,3,3}') return 'hypercube';
  if (entry.schlafli === '{3,3,3}') return 'simplex';
  if (entry.schlafli.includes('}x{') && !entry.schlafli.includes(',')) return 'duoprism';
  return 'prism_120';
}

export function getPuzzleBadgeKey(entry: PuzzleIndexEntry): PuzzleCatalogEntry['badgeKey'] {
  if (entry.file === '4-3-3_2.mc4d') return 'starter2x4';
  if (entry.file === '4-3-3_3.mc4d') return 'classic3x4';
  if (entry.file === '5-3-3_3.mc4d') return 'heavy';
  return undefined;
}

export function buildPuzzleCatalog(entries: PuzzleIndexEntry[]): PuzzleCatalogEntry[] {
  return entries.map((e) => ({
    ...e,
    family: classifyPuzzleFamily(e),
    badgeKey: getPuzzleBadgeKey(e),
  }));
}

export function groupCatalogByFamily(
  catalog: PuzzleCatalogEntry[],
): Array<{ family: PuzzleFamilyId; items: PuzzleCatalogEntry[] }> {
  const map = new Map<PuzzleFamilyId, PuzzleCatalogEntry[]>();
  for (const family of FAMILY_ORDER) {
    map.set(family, []);
  }
  for (const item of catalog) {
    const bucket = map.get(item.family);
    if (bucket) bucket.push(item);
  }
  return FAMILY_ORDER.map((family) => ({
    family,
    items: map.get(family) ?? [],
  })).filter((g) => g.items.length > 0);
}
