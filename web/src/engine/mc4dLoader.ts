/**
 * Little-endian binary parser for MagicCube4D `.mc4d` v1 files produced by Bake.java.
 *
 * Zero DOM, React, or Three.js dependencies.
 */

export interface PuzzleIndexEntry {
  file: string;
  schlafli: string;
  length: number;
  name: string;
  faces: number;
  stickers: number;
  cubies: number;
}

export interface Mc4dData {
  version: number;
  schlafli: string;
  edgeLength: number;
  nFaces: number;
  nStickers: number;
  nVerts: number;
  nGrips: number;
  nCubies: number;
  fullScramble: number;
  circumRadius: number;
  inRadius: number;
  faceCenters: Float32Array;       // nFaces * 4
  faceNormals: Float64Array;       // nFaces * 4 (inward unit normals)
  face2OppositeFace: Int32Array;   // nFaces (-1 if no opposite)
  faceColors: Float32Array;        // nFaces * 3 (RGB in [0, 1])
  cutStart: Int32Array;            // nFaces + 1
  cutOffsets: Float64Array;        // cutStart[nFaces]
  sticker2face: Int32Array;        // nStickers
  sticker2cubie: Int32Array;       // nStickers (raw MergeFind IDs, may be non-consecutive)
  stickerCenters: Float64Array;    // nStickers * 4
  stickerPolyStart: Int32Array;    // nStickers + 1
  polyVertStart: Int32Array;       // nPolys + 1
  polyVerts: Int32Array;           // total poly vertex references
  polyGrip: Int32Array;            // nPolys
  vertRel: Float32Array;           // nVerts * 4 (vertex - stickerCenter)
  vertSticker: Int32Array;         // nVerts
  grip2face: Int32Array;           // nGrips
  gripDims: Int32Array;            // nGrips
  orders: Int32Array;              // nGrips (symmetry order; 0 or 1 = non-twistable)
  gripCenters: Float32Array;       // nGrips * 4
  gripMatsFlat: Float64Array;      // nGrips * 16 (row-major 4x4)
  nicePoints: Float32Array;        // nNicePoints * 4
}

const EXPECTED_MAGIC = 'MC4D';
const SUPPORTED_VERSION = 1;

class BinaryReader {
  private readonly view: DataView;
  private readonly bytes: Uint8Array;
  private offset = 0;

  constructor(buffer: ArrayBuffer | Uint8Array) {
    if (buffer instanceof Uint8Array) {
      this.bytes = buffer;
      this.view = new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength);
    } else {
      this.bytes = new Uint8Array(buffer);
      this.view = new DataView(buffer);
    }
  }

  private ensure(n: number): void {
    if (this.offset + n > this.view.byteLength) {
      throw new Error(
        `Unexpected EOF in .mc4d at offset ${this.offset} (needed ${n} bytes, length ${this.view.byteLength})`,
      );
    }
  }

  ascii(length: number): string {
    this.ensure(length);
    let s = '';
    for (let i = 0; i < length; i++) {
      s += String.fromCharCode(this.bytes[this.offset + i]);
    }
    this.offset += length;
    return s;
  }

  u32(): number {
    this.ensure(4);
    const v = this.view.getUint32(this.offset, true);
    this.offset += 4;
    return v;
  }

  f32(): number {
    this.ensure(4);
    const v = this.view.getFloat32(this.offset, true);
    this.offset += 4;
    return v;
  }

  f64(): number {
    this.ensure(8);
    const v = this.view.getFloat64(this.offset, true);
    this.offset += 8;
    return v;
  }

  str(): string {
    const len = this.u32();
    this.ensure(len);
    const slice = this.bytes.subarray(this.offset, this.offset + len);
    this.offset += len;
    return new TextDecoder('utf-8').decode(slice);
  }

  // Element-by-element reads avoid unaligned TypedArray view errors.
  ints(): Int32Array {
    const count = this.u32();
    this.ensure(count * 4);
    const out = new Int32Array(count);
    for (let i = 0; i < count; i++) {
      out[i] = this.view.getInt32(this.offset, true);
      this.offset += 4;
    }
    return out;
  }

  floats(): Float32Array {
    const count = this.u32();
    this.ensure(count * 4);
    const out = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      out[i] = this.view.getFloat32(this.offset, true);
      this.offset += 4;
    }
    return out;
  }

  doubles(): Float64Array {
    const count = this.u32();
    this.ensure(count * 8);
    const out = new Float64Array(count);
    for (let i = 0; i < count; i++) {
      out[i] = this.view.getFloat64(this.offset, true);
      this.offset += 8;
    }
    return out;
  }

  get position(): number {
    return this.offset;
  }

  get byteLength(): number {
    return this.view.byteLength;
  }
}

export function parseMc4d(buffer: ArrayBuffer | Uint8Array): Mc4dData {
  const r = new BinaryReader(buffer);
  const magic = r.ascii(4);
  if (magic !== EXPECTED_MAGIC) {
    throw new Error(`Invalid .mc4d magic "${magic}", expected "${EXPECTED_MAGIC}"`);
  }
  const version = r.u32();
  if (version !== SUPPORTED_VERSION) {
    throw new Error(`Unsupported .mc4d version ${version}, expected ${SUPPORTED_VERSION}`);
  }

  const schlafli = r.str();
  const edgeLength = r.f64();
  const nFaces = r.u32();
  const nStickers = r.u32();
  const nVerts = r.u32();
  const nGrips = r.u32();
  const nCubies = r.u32();
  const fullScramble = r.u32();
  const circumRadius = r.f32();
  const inRadius = r.f32();

  const faceCenters = r.floats();
  const faceNormals = r.doubles();
  const face2OppositeFace = r.ints();
  const faceColors = r.floats();
  const cutStart = r.ints();
  const cutOffsets = r.doubles();
  const sticker2face = r.ints();
  const sticker2cubie = r.ints();
  const stickerCenters = r.doubles();
  const stickerPolyStart = r.ints();
  const polyVertStart = r.ints();
  const polyVerts = r.ints();
  const polyGrip = r.ints();
  const vertRel = r.floats();
  const vertSticker = r.ints();
  const grip2face = r.ints();
  const gripDims = r.ints();
  const orders = r.ints();
  const gripCenters = r.floats();
  const gripMatsFlat = r.doubles();
  const nicePoints = r.floats();

  if (faceCenters.length !== nFaces * 4) {
    throw new Error(`faceCenters length mismatch: ${faceCenters.length} vs ${nFaces * 4}`);
  }
  if (faceNormals.length !== nFaces * 4) {
    throw new Error(`faceNormals length mismatch: ${faceNormals.length} vs ${nFaces * 4}`);
  }
  if (sticker2face.length !== nStickers) {
    throw new Error(`sticker2face length mismatch: ${sticker2face.length} vs ${nStickers}`);
  }
  if (stickerCenters.length !== nStickers * 4) {
    throw new Error(`stickerCenters length mismatch: ${stickerCenters.length} vs ${nStickers * 4}`);
  }
  if (vertRel.length !== nVerts * 4) {
    throw new Error(`vertRel length mismatch: ${vertRel.length} vs ${nVerts * 4}`);
  }
  if (gripMatsFlat.length !== nGrips * 16) {
    throw new Error(`gripMatsFlat length mismatch: ${gripMatsFlat.length} vs ${nGrips * 16}`);
  }
  if (r.position !== r.byteLength) {
    throw new Error(
      `Trailing bytes in .mc4d: read ${r.position} of ${r.byteLength} bytes`,
    );
  }

  return {
    version,
    schlafli,
    edgeLength,
    nFaces,
    nStickers,
    nVerts,
    nGrips,
    nCubies,
    fullScramble,
    circumRadius,
    inRadius,
    faceCenters,
    faceNormals,
    face2OppositeFace,
    faceColors,
    cutStart,
    cutOffsets,
    sticker2face,
    sticker2cubie,
    stickerCenters,
    stickerPolyStart,
    polyVertStart,
    polyVerts,
    polyGrip,
    vertRel,
    vertSticker,
    grip2face,
    gripDims,
    orders,
    gripCenters,
    gripMatsFlat,
    nicePoints,
  };
}

export async function loadMc4d(url: string): Promise<Mc4dData> {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Failed to fetch puzzle binary "${url}": ${res.status} ${res.statusText}`);
  }
  const buf = await res.arrayBuffer();
  return parseMc4d(buf);
}

export async function loadPuzzleIndex(url = '/puzzles/index.json'): Promise<PuzzleIndexEntry[]> {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Failed to fetch puzzle index "${url}": ${res.status} ${res.statusText}`);
  }
  return (await res.json()) as PuzzleIndexEntry[];
}
