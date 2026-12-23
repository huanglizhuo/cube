import type { TFunction } from 'i18next';

export function getColorLabel(t: TFunction, nFaces: number, colorIdx: number): string {
  if (nFaces === 8 && colorIdx >= 0 && colorIdx < 8) {
    return t(`puzzle:hypercubeColors.${colorIdx}`);
  }
  return t('puzzle:genericColor', { index: colorIdx + 1 });
}

export function getPieceTypeLabel(t: TFunction, colorCount: number): string {
  if (colorCount >= 1 && colorCount <= 4) {
    return t(`puzzle:pieceTypes.${colorCount}`);
  }
  return t('puzzle:pieceTypes.other', { count: colorCount });
}

export function getPuzzleDisplayName(t: TFunction, file: string, fallbackName?: string): string {
  const id = file.replace(/\.mc4d$/, '');
  const translated = t(`puzzle:names.${id}`, { defaultValue: '' });
  if (translated) return translated;
  return fallbackName || id;
}
