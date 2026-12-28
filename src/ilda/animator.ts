import { optimizeShapesToIldaPoints } from './optimizer';
import { AnimationSettings, IldaFrame, LaserShape, SafetyReport } from './types';

function hslToHex(h: number, s: number, l: number): string {
  const hue = ((h % 360) + 360) % 360;
  const sat = s / 100;
  const light = l / 100;
  const c = (1 - Math.abs(2 * light - 1)) * sat;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = light - c / 2;
  let r = 0;
  let g = 0;
  let b = 0;
  if (hue < 60) {
    r = c;
    g = x;
  } else if (hue < 120) {
    r = x;
    g = c;
  } else if (hue < 180) {
    g = c;
    b = x;
  } else if (hue < 240) {
    g = x;
    b = c;
  } else if (hue < 300) {
    r = x;
    b = c;
  } else {
    r = c;
    b = x;
  }
  const toHex = (v: number) =>
    Math.round((v + m) * 255)
      .toString(16)
      .padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

const PULSE_PALETTE = [
  '#00ff00',
  '#00ffff',
  '#0066ff',
  '#ff00ff',
  '#ff0000',
  '#ffff00',
];

export function hasAnyAnimation(anim: AnimationSettings): boolean {
  return (
    anim.moveMode !== 'none' ||
    (anim.rotateEnabled && anim.rotateSpeed !== 0) ||
    anim.zoomEnabled ||
    anim.blinkEnabled ||
    anim.colorMode !== 'none'
  );
}

/**
 * Computes transformed shapes at normalized loop phase t in [0, 1).
 * Returns null when frame is blanked (blink off-phase).
 */
export function applyAnimationAtPhase(
  shapes: LaserShape[],
  anim: AnimationSettings,
  t: number
): LaserShape[] | null {
  if (anim.blinkEnabled) {
    const cycles = Math.max(1, anim.blinkSpeed);
    const phase = (t * cycles) % 1;
    if (phase >= 0.5) {
      return null; // Safe blanked frame
    }
  }

  let dx = 0;
  let dy = 0;
  if (anim.moveMode !== 'none') {
    const amp = 0.25;
    const angle = t * Math.PI * 2 * Math.max(1, Math.round(anim.moveSpeed / 2));
    if (anim.moveMode === 'horizontal') {
      dx = Math.sin(angle) * amp;
    } else if (anim.moveMode === 'vertical') {
      dy = Math.sin(angle) * amp;
    } else if (anim.moveMode === 'circle') {
      dx = Math.cos(angle) * amp;
      dy = Math.sin(angle) * amp;
    }
  }

  let dRot = 0;
  if (anim.rotateEnabled && anim.rotateSpeed !== 0) {
    dRot = t * 360 * anim.rotateSpeed;
  }

  let scale = 1;
  if (anim.zoomEnabled) {
    const cycles = Math.max(1, anim.zoomSpeed);
    scale = 0.65 + 0.35 * (0.5 + 0.5 * Math.sin(t * Math.PI * 2 * cycles));
  }

  return shapes.map((s, idx) => {
    let color = s.color;
    if (anim.colorMode === 'rainbow') {
      const hue = (t * 360 * anim.colorSpeed + idx * 45) % 360;
      color = hslToHex(hue, 100, 50);
    } else if (anim.colorMode === 'pulse') {
      const pIdx =
        Math.floor(t * PULSE_PALETTE.length * anim.colorSpeed) %
        PULSE_PALETTE.length;
      color = PULSE_PALETTE[pIdx];
    }

    return {
      ...s,
      x: Math.max(-0.85, Math.min(0.85, s.x * scale + dx)),
      y: Math.max(-0.85, Math.min(0.85, s.y * scale + dy)),
      width: s.width * scale,
      height: s.height * scale,
      rotation: s.rotation + dRot,
      color,
    };
  });
}

/**
 * Generates ILDA Format 5 frames (1 frame if static, 24 frames if animated)
 * with full safety optimization on every frame.
 */
export function buildAnimatedIldaFrames(
  shapes: LaserShape[],
  anim: AnimationSettings,
  baseName: string,
  frameCount = 24
): { frames: IldaFrame[]; worstReport: SafetyReport } {
  const animated = hasAnyAnimation(anim);
  const total = animated ? frameCount : 1;
  const frames: IldaFrame[] = [];
  let worstReport: SafetyReport | null = null;

  for (let i = 0; i < total; i++) {
    const t = total > 1 ? i / total : 0;
    const frameShapes = animated ? applyAnimationAtPhase(shapes, anim, t) : shapes;
    const { points, report } = optimizeShapesToIldaPoints(frameShapes ?? []);
    frames.push({
      name: baseName,
      company: 'LaserApp',
      points,
    });

    if (
      !worstReport ||
      report.pointCount > worstReport.pointCount ||
      (report.status === 'danger' && worstReport.status !== 'danger')
    ) {
      worstReport = report;
    }
  }

  return {
    frames,
    worstReport: worstReport ?? optimizeShapesToIldaPoints([]).report,
  };
}
