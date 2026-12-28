export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

export interface IldaPoint {
  x: number; // -32768 .. 32767
  y: number; // -32768 .. 32767
  r: number; // 0 .. 255
  g: number; // 0 .. 255
  b: number; // 0 .. 255
  blanked: boolean;
  lastPoint?: boolean;
}

export interface IldaFrame {
  name: string;
  company: string;
  points: IldaPoint[];
}

export type ShapeType =
  | 'square'
  | 'line'
  | 'circle'
  | 'triangle'
  | 'star'
  | 'freehand'
  | 'text';

export interface NormPoint {
  x: number;
  y: number;
}

export type StrokeThickness = 'thin' | 'medium' | 'thick';

export interface LaserShape {
  id: string;
  type: ShapeType;
  /** Center X in normalized coordinates [-1, 1] */
  x: number;
  /** Center Y in normalized coordinates [-1, 1] (up is +1, down is -1) */
  y: number;
  /** Width in normalized units (2.0 = full canvas width) */
  width: number;
  /** Height in normalized units (2.0 = full canvas height) */
  height: number;
  /** Rotation in degrees */
  rotation: number;
  /** Hex color, e.g. #00ff00 */
  color: string;
  /** Points relative to shape center (used for freehand or vertex-edited shapes) */
  points?: NormPoint[];
  /** Whether custom points form a closed loop (for edited square/triangle/star) */
  closed?: boolean;
  /** Text content (used for text shape) */
  text?: string;
  /** Stroke thickness / multi-pass boldness (used for text & shapes) */
  thickness?: StrokeThickness;
}

export type MoveAnimMode = 'none' | 'horizontal' | 'vertical' | 'circle';
export type ColorAnimMode = 'none' | 'rainbow' | 'pulse';

export interface AnimationSettings {
  moveMode: MoveAnimMode;
  moveSpeed: number; // 1..5
  rotateEnabled: boolean;
  rotateSpeed: number; // -5..5 (sign = direction)
  zoomEnabled: boolean;
  zoomSpeed: number; // 1..5
  blinkEnabled: boolean;
  blinkSpeed: number; // 1..5
  colorMode: ColorAnimMode;
  colorSpeed: number; // 1..5
}

export const DEFAULT_ANIMATION: AnimationSettings = {
  moveMode: 'none',
  moveSpeed: 2,
  rotateEnabled: false,
  rotateSpeed: 2,
  zoomEnabled: false,
  zoomSpeed: 2,
  blinkEnabled: false,
  blinkSpeed: 2,
  colorMode: 'none',
  colorSpeed: 2,
};

export interface SafetyReport {
  pointCount: number;
  litPoints: number;
  blankedPoints: number;
  maxLitStep: number;
  maxBlankStep: number;
  estimatedFpsAt20Kpps: number;
  status: 'ok' | 'warning' | 'danger';
  warnings: string[];
}
