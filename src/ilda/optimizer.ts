import { IldaPoint, LaserShape, NormPoint, RgbColor, SafetyReport } from './types';
import { textToStrokes } from './vectorFont';

export const ILDA_MAX_COORD = 32767;
export const ILDA_MIN_COORD = -32767;

/**
 * Conservative scanner settings for BeamZ Phoenix 3000 (20 kpps safe default).
 */
export const CONSERVATIVE_SCANNER = {
  kpps: 20000,
  maxLitStep: 800,
  maxBlankStep: 1000,
  cornerDwell: 3,
  blankSettleDwell: 3,
  recommendedMaxPoints: 800,
  hardMaxPoints: 2500,
} as const;

export function hexToRgb(hex: string): RgbColor {
  const clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    return {
      r: parseInt(clean[0] + clean[0], 16) || 0,
      g: parseInt(clean[1] + clean[1], 16) || 0,
      b: parseInt(clean[2] + clean[2], 16) || 0,
    };
  }
  if (clean.length >= 6) {
    return {
      r: parseInt(clean.slice(0, 2), 16) || 0,
      g: parseInt(clean.slice(2, 4), 16) || 0,
      b: parseInt(clean.slice(4, 6), 16) || 0,
    };
  }
  return { r: 0, g: 255, b: 0 };
}

export function clampCoord(v: number): number {
  return Math.max(ILDA_MIN_COORD, Math.min(ILDA_MAX_COORD, Math.round(v)));
}

export function normToIlda(v: number): number {
  return clampCoord(v * ILDA_MAX_COORD);
}

interface Vec2 {
  x: number;
  y: number;
}

/**
 * Ramer-Douglas-Peucker simplification for freehand strokes so scanner points stay lean.
 */
export function simplifyPolyline(pts: NormPoint[], epsilon = 0.015): NormPoint[] {
  if (pts.length <= 2) return pts;
  const first = pts[0];
  const last = pts[pts.length - 1];
  const dx = last.x - first.x;
  const dy = last.y - first.y;
  const lenSq = dx * dx + dy * dy;

  let maxDist = 0;
  let maxIdx = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    let dist: number;
    if (lenSq === 0) {
      dist = Math.hypot(pts[i].x - first.x, pts[i].y - first.y);
    } else {
      const t = Math.max(
        0,
        Math.min(1, ((pts[i].x - first.x) * dx + (pts[i].y - first.y) * dy) / lenSq)
      );
      dist = Math.hypot(pts[i].x - (first.x + t * dx), pts[i].y - (first.y + t * dy));
    }
    if (dist > maxDist) {
      maxDist = dist;
      maxIdx = i;
    }
  }

  if (maxDist > epsilon) {
    const left = simplifyPolyline(pts.slice(0, maxIdx + 1), epsilon);
    const right = simplifyPolyline(pts.slice(maxIdx), epsilon);
    return [...left.slice(0, -1), ...right];
  }
  return [first, last];
}

function interpolateSegment(
  from: Vec2,
  to: Vec2,
  maxStep: number,
  includeStart: boolean
): Vec2[] {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dist = Math.hypot(dx, dy);
  const steps = Math.max(1, Math.ceil(dist / maxStep));
  const out: Vec2[] = [];
  const startIdx = includeStart ? 0 : 1;
  for (let i = startIdx; i <= steps; i++) {
    const t = i / steps;
    out.push({
      x: clampCoord(from.x + dx * t),
      y: clampCoord(from.y + dy * t),
    });
  }
  return out;
}

/**
 * Returns editable local vertices (without duplicating the closing vertex) for polygonal shapes.
 * Returns null for shapes that don't expose individual vertex dragging (e.g. text, circle).
 */
export function getEditableLocalVertices(shape: LaserShape): {
  vertices: NormPoint[];
  closed: boolean;
} | null {
  if (shape.type === 'text' || shape.type === 'circle') {
    return null;
  }

  if (shape.points && shape.points.length >= 2) {
    const defaultClosed =
      shape.type === 'square' || shape.type === 'triangle' || shape.type === 'star';
    return {
      vertices: shape.points.map((p) => ({ x: p.x, y: p.y })),
      closed: shape.closed ?? defaultClosed,
    };
  }

  switch (shape.type) {
    case 'square':
      return {
        vertices: [
          { x: -0.5, y: 0.5 },
          { x: 0.5, y: 0.5 },
          { x: 0.5, y: -0.5 },
          { x: -0.5, y: -0.5 },
        ],
        closed: true,
      };
    case 'line':
      return {
        vertices: [
          { x: -0.5, y: 0 },
          { x: 0.5, y: 0 },
        ],
        closed: false,
      };
    case 'triangle':
      return {
        vertices: [
          { x: 0, y: 0.5 },
          { x: 0.5, y: -0.5 },
          { x: -0.5, y: -0.5 },
        ],
        closed: true,
      };
    case 'star': {
      const pts: NormPoint[] = [];
      const spikes = 5;
      for (let i = 0; i < spikes * 2; i++) {
        const r = i % 2 === 0 ? 0.5 : 0.21;
        const a = (i / (spikes * 2)) * Math.PI * 2 + Math.PI / 2;
        pts.push({ x: Math.cos(a) * r, y: Math.sin(a) * r });
      }
      return { vertices: pts, closed: true };
    }
    case 'freehand':
      return null;
  }
}

export function localToWorldPoint(pt: NormPoint, shape: LaserShape): NormPoint {
  const rad = (shape.rotation * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const sx = pt.x * shape.width;
  const sy = pt.y * shape.height;
  return {
    x: Math.max(-0.98, Math.min(0.98, shape.x + sx * cos - sy * sin)),
    y: Math.max(-0.98, Math.min(0.98, shape.y + sx * sin + sy * cos)),
  };
}

export function worldToLocalPoint(nx: number, ny: number, shape: LaserShape): NormPoint {
  const rad = (-shape.rotation * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const dx = nx - shape.x;
  const dy = ny - shape.y;
  const rx = dx * cos - dy * sin;
  const ry = dx * sin + dy * cos;
  const w = Math.abs(shape.width) < 0.02 ? 0.02 : shape.width;
  const h = Math.abs(shape.height) < 0.02 ? 0.02 : shape.height;
  return {
    x: rx / w,
    y: ry / h,
  };
}

export function getShapeEditableVerticesNorm(shape: LaserShape): NormPoint[] | null {
  const editable = getEditableLocalVertices(shape);
  if (!editable) return null;
  return editable.vertices.map((p) => localToWorldPoint(p, shape));
}

/**
 * Returns local strokes (in normalized [-0.5, 0.5] relative to shape width/height)
 * for any supported shape type. Used by both canvas preview and ILDA optimizer.
 */
export function getShapeLocalStrokes(shape: LaserShape): NormPoint[][] {
  if (shape.type === 'freehand') {
    const raw = shape.points ?? [];
    if (raw.length < 2) return [];
    return [simplifyPolyline(raw, 0.012)];
  }

  if (shape.type === 'circle') {
    const segs = 36;
    const overlap = 2; // small overdraw so galvo scanners fully close the loop before blanking
    const ring: NormPoint[] = [];
    for (let i = 0; i <= segs + overlap; i++) {
      const a = (i / segs) * Math.PI * 2;
      ring.push({ x: Math.cos(a) * 0.5, y: Math.sin(a) * 0.5 });
    }
    return [ring];
  }

  if (shape.type === 'text') {
    return textToStrokes(shape.text ?? 'LASER');
  }

  // Polygonal shapes (square, line, triangle, star) support custom edited vertices
  const editable = getEditableLocalVertices(shape);
  if (!editable || editable.vertices.length < 2) return [];
  const stroke = editable.closed
    ? [...editable.vertices, editable.vertices[0]]
    : editable.vertices;
  return [stroke];
}

export function getThicknessOffsets(shape: LaserShape): NormPoint[] {
  const t = shape.thickness ?? 'thin';
  if (t === 'thin') return [{ x: 0, y: 0 }];
  const baseScale = Math.max(0.15, Math.min(1.0, shape.height));
  if (t === 'medium') {
    const o = Math.max(0.004, Math.min(0.01, baseScale * 0.016));
    return [
      { x: -o, y: -o * 0.5 },
      { x: o, y: o * 0.5 },
    ];
  }
  // thick (3 passes)
  const o = Math.max(0.005, Math.min(0.014, baseScale * 0.022));
  return [
    { x: 0, y: 0 },
    { x: -o, y: -o },
    { x: o, y: o },
  ];
}

export function transformShapeStrokesNorm(shape: LaserShape): NormPoint[][] {
  const localStrokes = getShapeLocalStrokes(shape);
  const offsets = getThicknessOffsets(shape);
  const out: NormPoint[][] = [];

  for (const offset of offsets) {
    for (const stroke of localStrokes) {
      out.push(
        stroke.map((pt) => {
          const w = localToWorldPoint(pt, shape);
          return {
            x: Math.max(-0.98, Math.min(0.98, w.x + offset.x)),
            y: Math.max(-0.98, Math.min(0.98, w.y + offset.y)),
          };
        })
      );
    }
  }
  return out;
}

function distToSegment(px: number, py: number, a: NormPoint, b: NormPoint): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - a.x, py - a.y);
  const t = Math.max(0, Math.min(1, ((px - a.x) * dx + (py - a.y) * dy) / lenSq));
  return Math.hypot(px - (a.x + t * dx), py - (a.y + t * dy));
}

/**
 * Hit-tests a normalized point against a shape.
 * Hollow shapes (square, circle, triangle, star, line, freehand) only match near their outline
 * so clicking inside them can select inner objects (like text inside a circle).
 * Text matches its rotated bounding box so letters are easy to grab.
 */
export function isPointNearShape(
  nx: number,
  ny: number,
  shape: LaserShape,
  tolerance = 0.055
): boolean {
  if (shape.type === 'text') {
    const local = worldToLocalPoint(nx, ny, shape);
    const padX = shape.width > 0 ? 0.04 / shape.width : 0.1;
    const padY = shape.height > 0 ? 0.04 / shape.height : 0.1;
    return (
      Math.abs(local.x) <= 0.5 + padX &&
      Math.abs(local.y) <= 0.5 + padY
    );
  }

  const strokes = transformShapeStrokesNorm(shape);
  for (const stroke of strokes) {
    for (let i = 1; i < stroke.length; i++) {
      if (distToSegment(nx, ny, stroke[i - 1], stroke[i]) <= tolerance) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Converts shapes into scanner-safe ILDA points with blanking interpolation,
 * corner dwell, and single-beam protection.
 */
export function optimizeShapesToIldaPoints(shapes: LaserShape[]): {
  points: IldaPoint[];
  report: SafetyReport;
} {
  const points: IldaPoint[] = [];

  if (shapes.length === 0) {
    return {
      points: [
        { x: 0, y: 0, r: 0, g: 0, b: 0, blanked: true },
        { x: 0, y: 0, r: 0, g: 0, b: 0, blanked: true, lastPoint: true },
      ],
      report: {
        pointCount: 2,
        litPoints: 0,
        blankedPoints: 2,
        maxLitStep: 0,
        maxBlankStep: 0,
        estimatedFpsAt20Kpps: 10000,
        status: 'ok',
        warnings: ['Plátno je prázdné — exportuje se bezpečný zhasnutý snímek.'],
      },
    };
  }

  let cursor: Vec2 = { x: 0, y: 0 };
  points.push({ x: 0, y: 0, r: 0, g: 0, b: 0, blanked: true });

  for (const shape of shapes) {
    const localStrokes = getShapeLocalStrokes(shape);
    const offsets = getThicknessOffsets(shape);
    const rgb = hexToRgb(shape.color);
    const isSmooth = shape.type === 'circle' || shape.type === 'freehand';

    for (const localStroke of localStrokes) {
      if (localStroke.length < 2) continue;

      const worldBase: Vec2[] = localStroke.map((pt) => localToWorldPoint(pt, shape));
      const isClosed =
        Math.hypot(
          worldBase[0].x - worldBase[worldBase.length - 1].x,
          worldBase[0].y - worldBase[worldBase.length - 1].y
        ) < 0.005;

      // Single-beam protection: skip degenerate tiny strokes
      const baseIlda: Vec2[] = worldBase.map((p) => ({
        x: normToIlda(p.x),
        y: normToIlda(p.y),
      }));
      const minX = Math.min(...baseIlda.map((v) => v.x));
      const maxX = Math.max(...baseIlda.map((v) => v.x));
      const minY = Math.min(...baseIlda.map((v) => v.y));
      const maxY = Math.max(...baseIlda.map((v) => v.y));
      if (maxX - minX < 80 && maxY - minY < 80) {
        continue;
      }

      // Chain thickness passes continuously per stroke (ping-pong on open strokes)
      // to eliminate inter-pass blanking jumps, settle dwells, and redundant corner dwells.
      for (let passIdx = 0; passIdx < offsets.length; passIdx++) {
        const off = offsets[passIdx];
        const passVerts: Vec2[] = worldBase.map((p) => ({
          x: normToIlda(Math.max(-0.98, Math.min(0.98, p.x + off.x))),
          y: normToIlda(Math.max(-0.98, Math.min(0.98, p.y + off.y))),
        }));

        if (!isClosed && passIdx % 2 === 1) {
          passVerts.reverse();
        }

        const first = passVerts[0];
        const isFirstPass = passIdx === 0;
        const isLastPass = passIdx === offsets.length - 1;

        if (isFirstPass) {
          // 1. Blanked travel from cursor to stroke start
          const travel = interpolateSegment(
            cursor,
            first,
            CONSERVATIVE_SCANNER.maxBlankStep,
            false
          );
          for (const p of travel) {
            points.push({ x: p.x, y: p.y, r: 0, g: 0, b: 0, blanked: true });
          }

          // 2. Blanked settle dwell before laser ON
          for (let d = 0; d < CONSERVATIVE_SCANNER.blankSettleDwell; d++) {
            points.push({ x: first.x, y: first.y, r: 0, g: 0, b: 0, blanked: true });
          }

          // 3. Laser ON + start dwell
          const startDwell = isSmooth ? 1 : CONSERVATIVE_SCANNER.cornerDwell;
          for (let d = 0; d < startDwell; d++) {
            points.push({
              x: first.x,
              y: first.y,
              r: rgb.r,
              g: rgb.g,
              b: rgb.b,
              blanked: false,
            });
          }
        } else {
          // Continuous micro-transition onto the next offset pass (no blanking jump!)
          const bridge = interpolateSegment(
            cursor,
            first,
            CONSERVATIVE_SCANNER.maxLitStep,
            false
          );
          for (const p of bridge) {
            points.push({
              x: p.x,
              y: p.y,
              r: rgb.r,
              g: rgb.g,
              b: rgb.b,
              blanked: false,
            });
          }
        }

        // 4. Trace segments
        for (let i = 1; i < passVerts.length; i++) {
          const prev = passVerts[i - 1];
          const next = passVerts[i];
          const seg = interpolateSegment(
            prev,
            next,
            CONSERVATIVE_SCANNER.maxLitStep,
            false
          );
          for (const p of seg) {
            points.push({
              x: p.x,
              y: p.y,
              r: rgb.r,
              g: rgb.g,
              b: rgb.b,
              blanked: false,
            });
          }

          // Primary pass gets full corner dwell; extra thickness passes skip redundant dwells
          const dwellCount = isFirstPass
            ? isSmooth
              ? i === passVerts.length - 1
                ? 1
                : 0
              : i === passVerts.length - 1
              ? CONSERVATIVE_SCANNER.cornerDwell
              : CONSERVATIVE_SCANNER.cornerDwell - 1
            : 0;

          for (let d = 0; d < dwellCount; d++) {
            points.push({
              x: next.x,
              y: next.y,
              r: rgb.r,
              g: rgb.g,
              b: rgb.b,
              blanked: false,
            });
          }
          cursor = next;
        }

        // 5. Blanked settle only after the final pass of this stroke
        if (isLastPass) {
          for (let d = 0; d < CONSERVATIVE_SCANNER.blankSettleDwell; d++) {
            points.push({
              x: cursor.x,
              y: cursor.y,
              r: 0,
              g: 0,
              b: 0,
              blanked: true,
            });
          }
        }
      }
    }
  }

  // 6. Blanked return to center (0, 0)
  const returnHome = interpolateSegment(
    cursor,
    { x: 0, y: 0 },
    CONSERVATIVE_SCANNER.maxBlankStep,
    false
  );
  for (const p of returnHome) {
    points.push({ x: p.x, y: p.y, r: 0, g: 0, b: 0, blanked: true });
  }
  for (let d = 0; d < CONSERVATIVE_SCANNER.blankSettleDwell; d++) {
    points.push({ x: 0, y: 0, r: 0, g: 0, b: 0, blanked: true });
  }

  points[points.length - 1] = {
    ...points[points.length - 1],
    blanked: true,
    r: 0,
    g: 0,
    b: 0,
    lastPoint: true,
  };

  const report = analyzeSafety(points);
  return { points, report };
}

export function analyzeSafety(points: IldaPoint[]): SafetyReport {
  let litPoints = 0;
  let blankedPoints = 0;
  let maxLitStep = 0;
  let maxBlankStep = 0;

  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    if (p.blanked) blankedPoints++;
    else litPoints++;

    if (i > 0) {
      const prev = points[i - 1];
      const step = Math.hypot(p.x - prev.x, p.y - prev.y);
      if (p.blanked && prev.blanked) {
        maxBlankStep = Math.max(maxBlankStep, step);
      } else if (!p.blanked && !prev.blanked) {
        maxLitStep = Math.max(maxLitStep, step);
      }
    }
  }

  const fps =
    points.length > 0
      ? Math.round((CONSERVATIVE_SCANNER.kpps / points.length) * 10) / 10
      : 0;
  const warnings: string[] = [];
  let status: SafetyReport['status'] = 'ok';

  if (points.length > CONSERVATIVE_SCANNER.hardMaxPoints) {
    status = 'danger';
    warnings.push(
      `Příliš mnoho bodů (${points.length}). Při 20 kpps bude obraz silně blikat (${fps} FPS).`
    );
  } else if (points.length > CONSERVATIVE_SCANNER.recommendedMaxPoints) {
    status = 'warning';
    warnings.push(
      `Vyšší počet bodů (${points.length}). Obnovovací frekvence je cca ${fps} FPS — obraz může lehce poblikávat.`
    );
  }

  if (maxLitStep > CONSERVATIVE_SCANNER.maxLitStep * 1.2) {
    status = 'danger';
    warnings.push(
      `Příliš velký skok při svítícím paprsku (${Math.round(maxLitStep)}).`
    );
  }

  return {
    pointCount: points.length,
    litPoints,
    blankedPoints,
    maxLitStep: Math.round(maxLitStep),
    maxBlankStep: Math.round(maxBlankStep),
    estimatedFpsAt20Kpps: fps,
    status,
    warnings,
  };
}
