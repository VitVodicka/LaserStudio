import { IldaFrame, IldaPoint } from './types';

const HEADER_SIZE = 32;
const FORMAT5_RECORD_SIZE = 8;

function writeAscii8(view: DataView, offset: number, text: string): void {
  const clean = text.slice(0, 8).padEnd(8, ' ');
  for (let i = 0; i < 8; i++) {
    const code = clean.charCodeAt(i);
    view.setUint8(offset + i, code >= 32 && code <= 126 ? code : 32);
  }
}

function readAscii8(bytes: Uint8Array, offset: number): string {
  let s = '';
  for (let i = 0; i < 8; i++) {
    s += String.fromCharCode(bytes[offset + i]);
  }
  return s.trimEnd();
}

/**
 * Encodes frames into ILDA Format 5 (2D TrueColor BGR) binary buffer,
 * matching Showeditor / BeamZ Phoenix 3000 SD-card compatibility.
 */
export function encodeIldaFormat5(frames: IldaFrame[]): Uint8Array {
  if (frames.length === 0) {
    throw new Error('Nelze exportovat prázdný seznam snímků.');
  }

  const totalFrames = frames.length;
  let totalBytes = 0;
  for (const frame of frames) {
    totalBytes += HEADER_SIZE + frame.points.length * FORMAT5_RECORD_SIZE;
  }

  const buffer = new ArrayBuffer(totalBytes);
  const view = new DataView(buffer);
  let pos = 0;

  for (let fIdx = 0; fIdx < frames.length; fIdx++) {
    const frame = frames[fIdx];
    const numRecords = frame.points.length;

    // 0..3: "ILDA"
    view.setUint8(pos + 0, 0x49); // I
    view.setUint8(pos + 1, 0x4c); // L
    view.setUint8(pos + 2, 0x44); // D
    view.setUint8(pos + 3, 0x41); // A
    // 4..6: Reserved (0, 0, 0)
    view.setUint8(pos + 4, 0);
    view.setUint8(pos + 5, 0);
    view.setUint8(pos + 6, 0);
    // 7: Format code = 5 (2D True Color)
    view.setUint8(pos + 7, 5);
    // 8..15: Frame Name (8 ASCII chars)
    writeAscii8(view, pos + 8, frame.name || 'OBRAZ');
    // 16..23: Company Name (8 ASCII chars)
    writeAscii8(view, pos + 16, frame.company || 'LaserApp');
    // 24..25: Number of records (uint16 big-endian)
    view.setUint16(pos + 24, numRecords, false);
    // 26..27: Frame number (uint16 big-endian)
    view.setUint16(pos + 26, fIdx, false);
    // 28..29: Total frames (uint16 big-endian)
    view.setUint16(pos + 28, totalFrames, false);
    // 30: Projector number
    view.setUint8(pos + 30, 0);
    // 31: Reserved
    view.setUint8(pos + 31, 0);

    pos += HEADER_SIZE;

    for (let i = 0; i < numRecords; i++) {
      const pt = frame.points[i];
      const isLast = i === numRecords - 1 || Boolean(pt.lastPoint);
      const isBlanked = Boolean(pt.blanked);
      const status = (isLast ? 0x80 : 0x00) | (isBlanked ? 0x40 : 0x00);

      const x = Math.max(-32768, Math.min(32767, Math.round(pt.x)));
      const y = Math.max(-32768, Math.min(32767, Math.round(pt.y)));

      const r = isBlanked ? 0 : Math.max(0, Math.min(255, Math.round(pt.r)));
      const g = isBlanked ? 0 : Math.max(0, Math.min(255, Math.round(pt.g)));
      const b = isBlanked ? 0 : Math.max(0, Math.min(255, Math.round(pt.b)));

      view.setInt16(pos + 0, x, false);
      view.setInt16(pos + 2, y, false);
      view.setUint8(pos + 4, status);
      // ILDA Format 4/5 standard byte order: B, G, R
      view.setUint8(pos + 5, b);
      view.setUint8(pos + 6, g);
      view.setUint8(pos + 7, r);

      pos += FORMAT5_RECORD_SIZE;
    }
  }

  return new Uint8Array(buffer);
}

/**
 * Decodes an ILDA Format 4 or 5 binary buffer back into frames (for tests & preview).
 */
export function decodeIlda(bytes: Uint8Array): IldaFrame[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const frames: IldaFrame[] = [];
  let pos = 0;

  while (pos + HEADER_SIZE <= bytes.length) {
    const magic =
      String.fromCharCode(bytes[pos], bytes[pos + 1], bytes[pos + 2], bytes[pos + 3]);
    if (magic !== 'ILDA') {
      throw new Error(`Neplatná ILDA hlavička na pozici ${pos}: "${magic}"`);
    }
    const fmt = bytes[pos + 7];
    const name = readAscii8(bytes, pos + 8);
    const company = readAscii8(bytes, pos + 16);
    const numRecords = view.getUint16(pos + 24, false);
    pos += HEADER_SIZE;

    if (numRecords === 0) {
      break;
    }

    const recSize = fmt === 4 ? 10 : fmt === 5 ? 8 : fmt === 0 ? 8 : fmt === 1 ? 6 : 0;
    if (recSize === 0) {
      throw new Error(`Nepodporovaný ILDA formát: ${fmt}`);
    }
    if (pos + numRecords * recSize > bytes.length) {
      throw new Error('Neočekávaný konec ILDA souboru.');
    }

    const points: IldaPoint[] = [];
    for (let i = 0; i < numRecords; i++) {
      const recOff = pos + i * recSize;
      if (fmt === 5) {
        const x = view.getInt16(recOff, false);
        const y = view.getInt16(recOff + 2, false);
        const status = view.getUint8(recOff + 4);
        const b = view.getUint8(recOff + 5);
        const g = view.getUint8(recOff + 6);
        const r = view.getUint8(recOff + 7);
        points.push({
          x,
          y,
          r,
          g,
          b,
          blanked: (status & 0x40) !== 0,
          lastPoint: (status & 0x80) !== 0,
        });
      } else if (fmt === 4) {
        const x = view.getInt16(recOff, false);
        const y = view.getInt16(recOff + 2, false);
        const status = view.getUint8(recOff + 6);
        const b = view.getUint8(recOff + 7);
        const g = view.getUint8(recOff + 8);
        const r = view.getUint8(recOff + 9);
        points.push({
          x,
          y,
          r,
          g,
          b,
          blanked: (status & 0x40) !== 0,
          lastPoint: (status & 0x80) !== 0,
        });
      }
    }
    frames.push({ name, company, points });
    pos += numRecords * recSize;
  }

  return frames;
}

/**
 * Enforces strict 8.3 ASCII filename compatible with BeamZ / Chinese SD-card players:
 * max 8 chars [A-Z0-9_-], no diacritics, no spaces, ".ild" extension.
 */
export function sanitize83Filename(rawName: string): string {
  const withoutExt = rawName.replace(/\.ild$/i, '');
  const normalized = withoutExt
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 8);

  const base = normalized.length > 0 ? normalized : '001';
  return `${base}.ild`;
}
