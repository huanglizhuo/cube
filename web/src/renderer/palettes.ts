/**
 * Color palettes and symbol atlas generation for HyperCube4D Web.
 */
import * as THREE from 'three';

export type PaletteMode = 'default' | 'colorblind' | 'puzzle';
export type ThemeMode = 'dark' | 'light';

export type RgbTuple = [number, number, number];

/**
 * Modern, high-contrast 8-color palette for hypercube {4,3,3} cells.
 * Avoids harsh pure primaries while staying unmistakable against dark & light themes.
 */
export const DEFAULT_HYPERCUBE_PALETTE: readonly RgbTuple[] = [
  [0.95, 0.96, 0.98], // 0: Soft White
  [0.95, 0.78, 0.16], // 1: Amber Yellow
  [0.23, 0.56, 0.96], // 2: Cobalt Blue
  [0.18, 0.78, 0.48], // 3: Emerald Green
  [0.93, 0.30, 0.32], // 4: Coral Red
  [0.98, 0.53, 0.18], // 5: Tangerine Orange
  [0.64, 0.38, 0.94], // 6: Vivid Violet
  [0.16, 0.80, 0.86], // 7: Bright Cyan
];

/**
 * Okabe-Ito inspired 8-color colorblind-friendly palette.
 */
export const COLORBLIND_HYPERCUBE_PALETTE: readonly RgbTuple[] = [
  [0.94, 0.94, 0.96], // 0: White
  [0.94, 0.89, 0.26], // 1: Yellow (#F0E442)
  [0.00, 0.45, 0.70], // 2: Blue (#0072B2)
  [0.00, 0.62, 0.45], // 3: Bluish green (#009E73)
  [0.84, 0.37, 0.00], // 4: Vermilion (#D55E00)
  [0.90, 0.62, 0.00], // 5: Orange (#E69F00)
  [0.80, 0.47, 0.65], // 6: Reddish purple (#CC79A7)
  [0.34, 0.71, 0.91], // 7: Sky blue (#56B4E9)
];

/**
 * Resolves the RGB color table (length = nFaces) for a puzzle and palette mode.
 */
export function resolveFaceColors(
  faceColorsFlat: Float32Array,
  nFaces: number,
  mode: PaletteMode,
  customColors?: readonly RgbTuple[],
): RgbTuple[] {
  if (customColors && customColors.length >= nFaces) {
    return customColors.slice(0, nFaces).map((c) => [c[0], c[1], c[2]]);
  }
  if (nFaces === 8 && mode === 'default') {
    return DEFAULT_HYPERCUBE_PALETTE.map((c) => [c[0], c[1], c[2]]);
  }
  if (nFaces === 8 && mode === 'colorblind') {
    return COLORBLIND_HYPERCUBE_PALETTE.map((c) => [c[0], c[1], c[2]]);
  }

  const out: RgbTuple[] = new Array(nFaces);
  for (let f = 0; f < nFaces; f++) {
    const i = f * 3;
    out[f] = [faceColorsFlat[i], faceColorsFlat[i + 1], faceColorsFlat[i + 2]];
  }
  return out;
}

export function rgbToHexString(rgb: RgbTuple): string {
  const r = Math.max(0, Math.min(255, Math.round(rgb[0] * 255)));
  const g = Math.max(0, Math.min(255, Math.round(rgb[1] * 255)));
  const b = Math.max(0, Math.min(255, Math.round(rgb[2] * 255)));
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

/**
 * Generates a 4x4 grid CanvasTexture (16 cells) with crisp digits "1".."16"
 * rendered in white alpha for high-contrast luminance-aware shader compositing.
 */
export function createSymbolAtlas(cellSize = 128): THREE.CanvasTexture {
  const cols = 4;
  const rows = 4;
  const canvas = document.createElement('canvas');
  canvas.width = cols * cellSize;
  canvas.height = rows * cellSize;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (let i = 0; i < 16; i++) {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const cx = col * cellSize + cellSize * 0.5;
      const cy = row * cellSize + cellSize * 0.5;
      const label = i < 9 ? `${i + 1}` : `${i + 1}`;
      const fontSize = label.length > 1 ? cellSize * 0.48 : cellSize * 0.58;

      // Subtle dark outline ring (stored in RGB=0, alpha=0.35 -> shader uses R as glyph, G as halo)
      // Better yet: simple crisp white glyph alpha with bold font and subtle stroke.
      ctx.font = `800 ${Math.round(fontSize)}px ui-sans-serif, system-ui, -apple-system, sans-serif`;

      // Green channel: soft halo mask for contrast on ambiguous mid-luminance stickers
      ctx.lineJoin = 'round';
      ctx.lineWidth = Math.max(4, cellSize * 0.11);
      ctx.strokeStyle = 'rgba(0, 255, 0, 0.85)';
      ctx.strokeText(label, cx, cy + cellSize * 0.02);

      // Red channel: crisp glyph core
      ctx.fillStyle = 'rgba(255, 255, 255, 1.0)';
      ctx.fillText(label, cx, cy + cellSize * 0.02);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.flipY = false;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}
