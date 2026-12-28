import { NormPoint } from './types';

/**
 * Single-stroke vector font optimized for laser galvo scanners.
 * Each glyph is defined in normalized coordinates: x in [0, 1], y in [0, 1] (bottom-left to top-right).
 * Each stroke is an array of connected points (pen down).
 */
type GlyphStrokes = NormPoint[][];

const GLYPHS: Record<string, GlyphStrokes> = {
  A: [
    [{ x: 0, y: 0 }, { x: 0.5, y: 1 }, { x: 1, y: 0 }],
    [{ x: 0.2, y: 0.35 }, { x: 0.8, y: 0.35 }],
  ],
  B: [
    [
      { x: 0, y: 0 },
      { x: 0, y: 1 },
      { x: 0.75, y: 1 },
      { x: 0.95, y: 0.85 },
      { x: 0.95, y: 0.65 },
      { x: 0.7, y: 0.5 },
      { x: 0, y: 0.5 },
    ],
    [
      { x: 0.7, y: 0.5 },
      { x: 1, y: 0.35 },
      { x: 1, y: 0.15 },
      { x: 0.75, y: 0 },
      { x: 0, y: 0 },
    ],
  ],
  C: [
    [
      { x: 0.95, y: 0.82 },
      { x: 0.7, y: 1 },
      { x: 0.25, y: 1 },
      { x: 0, y: 0.75 },
      { x: 0, y: 0.25 },
      { x: 0.25, y: 0 },
      { x: 0.7, y: 0 },
      { x: 0.95, y: 0.18 },
    ],
  ],
  D: [
    [
      { x: 0, y: 0 },
      { x: 0, y: 1 },
      { x: 0.65, y: 1 },
      { x: 1, y: 0.72 },
      { x: 1, y: 0.28 },
      { x: 0.65, y: 0 },
      { x: 0, y: 0 },
    ],
  ],
  E: [
    [{ x: 0.95, y: 1 }, { x: 0, y: 1 }, { x: 0, y: 0 }, { x: 0.95, y: 0 }],
    [{ x: 0, y: 0.5 }, { x: 0.75, y: 0.5 }],
  ],
  F: [
    [{ x: 0.95, y: 1 }, { x: 0, y: 1 }, { x: 0, y: 0 }],
    [{ x: 0, y: 0.5 }, { x: 0.75, y: 0.5 }],
  ],
  G: [
    [
      { x: 0.95, y: 0.82 },
      { x: 0.7, y: 1 },
      { x: 0.25, y: 1 },
      { x: 0, y: 0.75 },
      { x: 0, y: 0.25 },
      { x: 0.25, y: 0 },
      { x: 0.75, y: 0 },
      { x: 1, y: 0.25 },
      { x: 1, y: 0.48 },
      { x: 0.55, y: 0.48 },
    ],
  ],
  H: [
    [{ x: 0, y: 0 }, { x: 0, y: 1 }],
    [{ x: 0, y: 0.5 }, { x: 1, y: 0.5 }],
    [{ x: 1, y: 1 }, { x: 1, y: 0 }],
  ],
  I: [[{ x: 0.5, y: 1 }, { x: 0.5, y: 0 }]],
  J: [
    [
      { x: 0.9, y: 1 },
      { x: 0.9, y: 0.25 },
      { x: 0.65, y: 0 },
      { x: 0.25, y: 0 },
      { x: 0, y: 0.22 },
    ],
  ],
  K: [
    [{ x: 0, y: 1 }, { x: 0, y: 0 }],
    [{ x: 0.95, y: 1 }, { x: 0, y: 0.45 }, { x: 0.95, y: 0 }],
  ],
  L: [[{ x: 0, y: 1 }, { x: 0, y: 0 }, { x: 0.95, y: 0 }]],
  M: [[{ x: 0, y: 0 }, { x: 0, y: 1 }, { x: 0.5, y: 0.4 }, { x: 1, y: 1 }, { x: 1, y: 0 }]],
  N: [[{ x: 0, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 0 }, { x: 1, y: 1 }]],
  O: [
    [
      { x: 0.25, y: 1 },
      { x: 0.75, y: 1 },
      { x: 1, y: 0.75 },
      { x: 1, y: 0.25 },
      { x: 0.75, y: 0 },
      { x: 0.25, y: 0 },
      { x: 0, y: 0.25 },
      { x: 0, y: 0.75 },
      { x: 0.25, y: 1 },
    ],
  ],
  P: [
    [
      { x: 0, y: 0 },
      { x: 0, y: 1 },
      { x: 0.75, y: 1 },
      { x: 1, y: 0.82 },
      { x: 1, y: 0.62 },
      { x: 0.75, y: 0.45 },
      { x: 0, y: 0.45 },
    ],
  ],
  Q: [
    [
      { x: 0.25, y: 1 },
      { x: 0.75, y: 1 },
      { x: 1, y: 0.75 },
      { x: 1, y: 0.25 },
      { x: 0.75, y: 0 },
      { x: 0.25, y: 0 },
      { x: 0, y: 0.25 },
      { x: 0, y: 0.75 },
      { x: 0.25, y: 1 },
    ],
    [{ x: 0.6, y: 0.3 }, { x: 1, y: 0 }],
  ],
  R: [
    [
      { x: 0, y: 0 },
      { x: 0, y: 1 },
      { x: 0.75, y: 1 },
      { x: 1, y: 0.82 },
      { x: 1, y: 0.62 },
      { x: 0.75, y: 0.48 },
      { x: 0, y: 0.48 },
    ],
    [{ x: 0.55, y: 0.48 }, { x: 1, y: 0 }],
  ],
  S: [
    [
      { x: 0.95, y: 0.85 },
      { x: 0.7, y: 1 },
      { x: 0.25, y: 1 },
      { x: 0, y: 0.82 },
      { x: 0, y: 0.65 },
      { x: 0.25, y: 0.52 },
      { x: 0.75, y: 0.45 },
      { x: 1, y: 0.3 },
      { x: 1, y: 0.15 },
      { x: 0.75, y: 0 },
      { x: 0.25, y: 0 },
      { x: 0, y: 0.15 },
    ],
  ],
  T: [
    [{ x: 0, y: 1 }, { x: 1, y: 1 }],
    [{ x: 0.5, y: 1 }, { x: 0.5, y: 0 }],
  ],
  U: [
    [
      { x: 0, y: 1 },
      { x: 0, y: 0.25 },
      { x: 0.25, y: 0 },
      { x: 0.75, y: 0 },
      { x: 1, y: 0.25 },
      { x: 1, y: 1 },
    ],
  ],
  V: [[{ x: 0, y: 1 }, { x: 0.5, y: 0 }, { x: 1, y: 1 }]],
  W: [
    [
      { x: 0, y: 1 },
      { x: 0.25, y: 0 },
      { x: 0.5, y: 0.6 },
      { x: 0.75, y: 0 },
      { x: 1, y: 1 },
    ],
  ],
  X: [
    [{ x: 0, y: 1 }, { x: 1, y: 0 }],
    [{ x: 1, y: 1 }, { x: 0, y: 0 }],
  ],
  Y: [
    [{ x: 0, y: 1 }, { x: 0.5, y: 0.5 }, { x: 1, y: 1 }],
    [{ x: 0.5, y: 0.5 }, { x: 0.5, y: 0 }],
  ],
  Z: [[{ x: 0, y: 1 }, { x: 1, y: 1 }, { x: 0, y: 0 }, { x: 1, y: 0 }]],
  '0': [
    [
      { x: 0.25, y: 1 },
      { x: 0.75, y: 1 },
      { x: 1, y: 0.75 },
      { x: 1, y: 0.25 },
      { x: 0.75, y: 0 },
      { x: 0.25, y: 0 },
      { x: 0, y: 0.25 },
      { x: 0, y: 0.75 },
      { x: 0.25, y: 1 },
    ],
    [{ x: 0.15, y: 0.15 }, { x: 0.85, y: 0.85 }],
  ],
  '1': [
    [{ x: 0.25, y: 0.75 }, { x: 0.55, y: 1 }, { x: 0.55, y: 0 }],
    [{ x: 0.2, y: 0 }, { x: 0.9, y: 0 }],
  ],
  '2': [
    [
      { x: 0.05, y: 0.8 },
      { x: 0.3, y: 1 },
      { x: 0.75, y: 1 },
      { x: 1, y: 0.8 },
      { x: 1, y: 0.6 },
      { x: 0, y: 0 },
      { x: 1, y: 0 },
    ],
  ],
  '3': [
    [
      { x: 0.05, y: 0.85 },
      { x: 0.3, y: 1 },
      { x: 0.75, y: 1 },
      { x: 1, y: 0.8 },
      { x: 0.95, y: 0.6 },
      { x: 0.45, y: 0.52 },
      { x: 0.95, y: 0.4 },
      { x: 1, y: 0.2 },
      { x: 0.75, y: 0 },
      { x: 0.25, y: 0 },
      { x: 0, y: 0.15 },
    ],
  ],
  '4': [
    [{ x: 0.75, y: 0 }, { x: 0.75, y: 1 }, { x: 0, y: 0.32 }, { x: 1, y: 0.32 }],
  ],
  '5': [
    [
      { x: 0.95, y: 1 },
      { x: 0.1, y: 1 },
      { x: 0.05, y: 0.55 },
      { x: 0.75, y: 0.55 },
      { x: 1, y: 0.38 },
      { x: 1, y: 0.18 },
      { x: 0.75, y: 0 },
      { x: 0.2, y: 0 },
      { x: 0, y: 0.15 },
    ],
  ],
  '6': [
    [
      { x: 0.85, y: 0.92 },
      { x: 0.55, y: 1 },
      { x: 0.2, y: 0.9 },
      { x: 0, y: 0.55 },
      { x: 0, y: 0.2 },
      { x: 0.25, y: 0 },
      { x: 0.75, y: 0 },
      { x: 1, y: 0.22 },
      { x: 1, y: 0.42 },
      { x: 0.75, y: 0.58 },
      { x: 0.2, y: 0.58 },
      { x: 0, y: 0.42 },
    ],
  ],
  '7': [[{ x: 0, y: 1 }, { x: 1, y: 1 }, { x: 0.35, y: 0 }]],
  '8': [
    [
      { x: 0.5, y: 0.52 },
      { x: 0.1, y: 0.68 },
      { x: 0.1, y: 0.88 },
      { x: 0.35, y: 1 },
      { x: 0.65, y: 1 },
      { x: 0.9, y: 0.88 },
      { x: 0.9, y: 0.68 },
      { x: 0.5, y: 0.52 },
      { x: 0, y: 0.35 },
      { x: 0, y: 0.15 },
      { x: 0.25, y: 0 },
      { x: 0.75, y: 0 },
      { x: 1, y: 0.15 },
      { x: 1, y: 0.35 },
      { x: 0.5, y: 0.52 },
    ],
  ],
  '9': [
    [
      { x: 0.15, y: 0.08 },
      { x: 0.45, y: 0 },
      { x: 0.8, y: 0.1 },
      { x: 1, y: 0.45 },
      { x: 1, y: 0.8 },
      { x: 0.75, y: 1 },
      { x: 0.25, y: 1 },
      { x: 0, y: 0.78 },
      { x: 0, y: 0.58 },
      { x: 0.25, y: 0.42 },
      { x: 0.8, y: 0.42 },
      { x: 1, y: 0.58 },
    ],
  ],
  '!': [
    [{ x: 0.5, y: 1 }, { x: 0.5, y: 0.25 }],
    [{ x: 0.5, y: 0.08 }, { x: 0.5, y: 0 }],
  ],
  '?': [
    [
      { x: 0.1, y: 0.78 },
      { x: 0.35, y: 1 },
      { x: 0.75, y: 1 },
      { x: 0.95, y: 0.8 },
      { x: 0.9, y: 0.58 },
      { x: 0.5, y: 0.42 },
      { x: 0.5, y: 0.24 },
    ],
    [{ x: 0.5, y: 0.08 }, { x: 0.5, y: 0 }],
  ],
  '-': [[{ x: 0.15, y: 0.5 }, { x: 0.85, y: 0.5 }]],
  '+': [
    [{ x: 0.15, y: 0.5 }, { x: 0.85, y: 0.5 }],
    [{ x: 0.5, y: 0.15 }, { x: 0.5, y: 0.85 }],
  ],
  '.': [[{ x: 0.45, y: 0.05 }, { x: 0.55, y: 0.05 }]],
  ':': [
    [{ x: 0.45, y: 0.65 }, { x: 0.55, y: 0.65 }],
    [{ x: 0.45, y: 0.15 }, { x: 0.55, y: 0.15 }],
  ],
  '/': [[{ x: 0.1, y: 0 }, { x: 0.9, y: 1 }]],
};

const CARON: GlyphStrokes = [
  [{ x: 0.25, y: 1.28 }, { x: 0.5, y: 1.08 }, { x: 0.75, y: 1.28 }],
];
const ACUTE: GlyphStrokes = [[{ x: 0.4, y: 1.08 }, { x: 0.68, y: 1.28 }]];
const RING: GlyphStrokes = [
  [
    { x: 0.4, y: 1.15 },
    { x: 0.5, y: 1.28 },
    { x: 0.6, y: 1.15 },
    { x: 0.5, y: 1.05 },
    { x: 0.4, y: 1.15 },
  ],
];

const CZECH_MAP: Record<string, { base: string; accent: GlyphStrokes }> = {
  Á: { base: 'A', accent: ACUTE },
  Č: { base: 'C', accent: CARON },
  Ď: { base: 'D', accent: CARON },
  É: { base: 'E', accent: ACUTE },
  Ě: { base: 'E', accent: CARON },
  Í: { base: 'I', accent: ACUTE },
  Ň: { base: 'N', accent: CARON },
  Ó: { base: 'O', accent: ACUTE },
  Ř: { base: 'R', accent: CARON },
  Š: { base: 'S', accent: CARON },
  Ť: { base: 'T', accent: CARON },
  Ú: { base: 'U', accent: ACUTE },
  Ů: { base: 'U', accent: RING },
  Ý: { base: 'Y', accent: ACUTE },
  Ž: { base: 'Z', accent: CARON },
};

/**
 * Converts a string into centered normalized strokes inside [-0.5, 0.5] x [-0.5, 0.5]
 * scaled to the requested shape width & height.
 */
export function textToStrokes(text: string): NormPoint[][] {
  const upper = (text || 'LASER').toUpperCase();
  const chars = Array.from(upper);
  if (chars.length === 0) return [];

  const charW = 1.0;
  const gap = 0.35;
  const totalW = chars.length * charW + Math.max(0, chars.length - 1) * gap;
  const strokes: NormPoint[][] = [];

  chars.forEach((ch, idx) => {
    if (ch === ' ') return;
    const xOffset = idx * (charW + gap) - totalW / 2;

    const czech = CZECH_MAP[ch];
    const baseKey = czech ? czech.base : ch;
    const baseGlyph = GLYPHS[baseKey];
    if (!baseGlyph) return;

    const glyphStrokes = czech ? [...baseGlyph, ...czech.accent] : baseGlyph;
    for (const stroke of glyphStrokes) {
      strokes.push(
        stroke.map((pt) => ({
          x: (xOffset + pt.x) / Math.max(1, totalW),
          y: pt.y - 0.5,
        }))
      );
    }
  });

  return strokes;
}
