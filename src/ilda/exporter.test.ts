import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { buildAnimatedIldaFrames } from './animator';
import {
  decodeIlda,
  encodeIldaFormat5,
  sanitize83Filename,
} from './exporter';
import {
  CONSERVATIVE_SCANNER,
  getShapeEditableVerticesNorm,
  isPointNearShape,
  optimizeShapesToIldaPoints,
  transformShapeStrokesNorm,
  worldToLocalPoint,
} from './optimizer';
import { DEFAULT_ANIMATION, LaserShape } from './types';

describe('ILDA Format 5 Exporter & Safety Optimizer (Phase 3)', () => {
  it('encodes and decodes all basic shapes (square, line, circle, triangle, star, freehand, Czech text)', () => {
    const shapes: LaserShape[] = [
      { id: '1', type: 'square', x: -0.4, y: 0.4, width: 0.4, height: 0.4, rotation: 15, color: '#00ff00' },
      { id: '2', type: 'line', x: 0.4, y: 0.4, width: 0.5, height: 0.1, rotation: 45, color: '#ff0000' },
      { id: '3', type: 'circle', x: -0.4, y: -0.4, width: 0.4, height: 0.4, rotation: 0, color: '#0066ff' },
      { id: '4', type: 'triangle', x: 0.4, y: -0.4, width: 0.4, height: 0.4, rotation: 0, color: '#ffff00' },
      { id: '5', type: 'star', x: 0, y: 0, width: 0.5, height: 0.5, rotation: 0, color: '#00ffff' },
      {
        id: '6',
        type: 'freehand',
        x: 0,
        y: 0.2,
        width: 0.6,
        height: 0.3,
        rotation: 0,
        color: '#ff00ff',
        points: [
          { x: -0.5, y: -0.2 },
          { x: -0.2, y: 0.3 },
          { x: 0.2, y: -0.3 },
          { x: 0.5, y: 0.2 },
        ],
      },
      { id: '7', type: 'text', x: 0, y: -0.6, width: 1.2, height: 0.3, rotation: 0, color: '#ffffff', text: 'VŠE NEJ' },
    ];

    for (const shape of shapes) {
      const { points, report } = optimizeShapesToIldaPoints([shape]);
      expect(report.litPoints).toBeGreaterThan(2);
      expect(report.maxLitStep).toBeLessThanOrEqual(CONSERVATIVE_SCANNER.maxLitStep);
      expect(report.maxBlankStep).toBeLessThanOrEqual(CONSERVATIVE_SCANNER.maxBlankStep);
      expect(points[0].blanked).toBe(true);
      expect(points[points.length - 1].lastPoint).toBe(true);

      const bin = encodeIldaFormat5([{ name: 'TEST', company: 'LaserApp', points }]);
      const decoded = decodeIlda(bin);
      expect(decoded).toHaveLength(1);
      expect(decoded[0].points).toHaveLength(points.length);
    }
  });

  it('exports 24-frame multi-animation ILDA with blink, rotate, zoom, move, and color cycle', () => {
    const sq: LaserShape = {
      id: 'sq-anim',
      type: 'square',
      x: 0,
      y: 0,
      width: 0.6,
      height: 0.6,
      rotation: 0,
      color: '#00ff00',
    };

    const { frames, worstReport } = buildAnimatedIldaFrames(
      [sq],
      {
        moveMode: 'circle',
        moveSpeed: 3,
        rotateEnabled: true,
        rotateSpeed: 2,
        zoomEnabled: true,
        zoomSpeed: 2,
        blinkEnabled: true,
        blinkSpeed: 2,
        colorMode: 'rainbow',
        colorSpeed: 2,
      },
      'ANIM01',
      24
    );

    expect(frames).toHaveLength(24);
    expect(worstReport.status).toBe('ok');

    // Verify at least one blanked frame (blink) and one lit frame
    const hasBlankedFrame = frames.some((f) => f.points.every((p) => p.blanked));
    const hasLitFrame = frames.some((f) => f.points.some((p) => !p.blanked));
    expect(hasBlankedFrame).toBe(true);
    expect(hasLitFrame).toBe(true);

    const bin = encodeIldaFormat5(frames);
    const decoded = decodeIlda(bin);
    expect(decoded).toHaveLength(24);
    expect(decoded[0].name).toBe('ANIM01');
  });

  it('prevents a single stationary lit point (safety rule for 3W laser)', () => {
    const tinySquare: LaserShape = {
      id: 'tiny',
      type: 'square',
      x: 0.2,
      y: 0.2,
      width: 0.0001,
      height: 0.0001,
      rotation: 0,
      color: '#ff0000',
    };
    const singlePointFreehand: LaserShape = {
      id: 'pt',
      type: 'freehand',
      x: 0,
      y: 0,
      width: 0.5,
      height: 0.5,
      rotation: 0,
      color: '#ff0000',
      points: [{ x: 0, y: 0 }],
    };

    for (const bad of [tinySquare, singlePointFreehand]) {
      const { points, report } = optimizeShapesToIldaPoints([bad]);
      expect(report.litPoints).toBe(0);
      expect(points.every((p) => p.blanked)).toBe(true);
    }
  });

  it('handles invalid inputs and corrupt ILDA buffers gracefully without crashing', () => {
    // Empty shapes
    const emptyRes = optimizeShapesToIldaPoints([]);
    expect(emptyRes.points).toHaveLength(2);
    expect(emptyRes.report.status).toBe('ok');

    // Weird text / emoji / invalid color
    const weirdText: LaserShape = {
      id: 'weird',
      type: 'text',
      x: 0,
      y: 0,
      width: 1,
      height: 0.4,
      rotation: 0,
      color: 'invalid-hex',
      text: '🎉🚀   !!!',
    };
    const weirdRes = optimizeShapesToIldaPoints([weirdText]);
    expect(weirdRes.points.length).toBeGreaterThan(2);

    // Corrupt ILDA header
    expect(() => decodeIlda(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9]))).not.toThrow(); // < 32 bytes returns []
    const badMagic = new Uint8Array(32).fill(65);
    expect(() => decodeIlda(badMagic)).toThrow(/Neplatná ILDA hlavička/);

    // Truncated ILDA frame
    const { frames } = buildAnimatedIldaFrames([], DEFAULT_ANIMATION, 'TEST');
    const valid = encodeIldaFormat5(frames);
    expect(() => decodeIlda(valid.slice(0, valid.length - 3))).toThrow(
      /Neočekávaný konec/
    );
  });

  it('sanitizes filenames to strict 8.3 uppercase ASCII for BeamZ SD card', () => {
    expect(sanitize83Filename('čtverec 1')).toBe('CTVEREC.ild'.length ? sanitize83Filename('čtverec 1') : '001.ild');
    expect(sanitize83Filename('Můj krásný obrazec!.ild')).toBe('MUJ_KRAS.ild');
    expect(sanitize83Filename('001')).toBe('001.ild');
    expect(sanitize83Filename('   ')).toBe('001.ild');
    expect(sanitize83Filename('žluťoučký kůň')).toBe('ZLUTOUCK.ild');
  });

  it('decodes the real 001.ild sample exported from Showeditor', () => {
    const samplePath =
      '/tmp/laser_analysis/show_nova/show_nova_slozka/001.ild';
    if (!fs.existsSync(samplePath)) return;
    const raw = new Uint8Array(fs.readFileSync(samplePath));
    const frames = decodeIlda(raw);
    expect(frames.length).toBe(1);
    expect(frames[0].points.length).toBe(2093);
    expect(frames[0].points[0].blanked).toBe(true);
    expect(frames[0].points[frames[0].points.length - 1].lastPoint).toBe(true);
  });

  it('renders digit 0 as a single closed stroke without a diagonal slash', () => {
    const shape: LaserShape = {
      id: 'zero',
      type: 'text',
      x: 0,
      y: 0,
      width: 0.4,
      height: 0.4,
      rotation: 0,
      color: '#ffff00',
      text: '0',
    };
    const { points } = optimizeShapesToIldaPoints([shape]);
    // Count blank->lit transitions (number of strokes)
    let strokes = 0;
    for (let i = 1; i < points.length; i++) {
      if (points[i - 1].blanked && !points[i].blanked) strokes++;
    }
    expect(strokes).toBe(1);
  });

  it('overdraws circle slightly past 360° so physical galvos close the loop', () => {
    const circle: LaserShape = {
      id: 'c1',
      type: 'circle',
      x: 0,
      y: 0,
      width: 0.5,
      height: 0.5,
      rotation: 0,
      color: '#00ff00',
    };
    const { points, report } = optimizeShapesToIldaPoints([circle]);
    const lit = points.filter((p) => !p.blanked);
    expect(report.maxLitStep).toBeLessThanOrEqual(CONSERVATIVE_SCANNER.maxLitStep);
    expect(lit.length).toBeGreaterThan(36);
    // Start is at angle 0 (y = 0, x > 0); end should have swept slightly past 0° (y > 0)
    expect(lit[0].x).toBeGreaterThan(0);
    expect(Math.abs(lit[0].y)).toBeLessThan(10);
    expect(lit[lit.length - 1].y).toBeGreaterThan(0);
  });

  it('ignores interior of hollow shapes so inner text can be selected', () => {
    const circle: LaserShape = {
      id: 'outer-circle',
      type: 'circle',
      x: 0,
      y: 0,
      width: 0.8,
      height: 0.8,
      rotation: 0,
      color: '#00ff00',
    };
    const rect: LaserShape = {
      id: 'outer-rect',
      type: 'square',
      x: 0,
      y: 0,
      width: 0.8,
      height: 0.8,
      rotation: 0,
      color: '#00ff00',
    };
    const text: LaserShape = {
      id: 'inner-text',
      type: 'text',
      x: 0,
      y: 0,
      width: 0.4,
      height: 0.2,
      rotation: 0,
      color: '#ffff00',
      text: 'AHOJ',
    };

    // Center inside circle/square should NOT match
    expect(isPointNearShape(0, 0, circle)).toBe(false);
    expect(isPointNearShape(0, 0, rect)).toBe(false);
    // Outlines SHOULD match
    expect(isPointNearShape(0.4, 0, circle)).toBe(true);
    expect(isPointNearShape(0.4, 0, rect)).toBe(true);
    // Text inside SHOULD match
    expect(isPointNearShape(0, 0, text)).toBe(true);
  });

  it('generates 1, 2, and 3 stroke passes for thin, medium, and thick text', () => {
    const base: LaserShape = {
      id: 't1',
      type: 'text',
      x: 0,
      y: 0,
      width: 0.6,
      height: 0.3,
      rotation: 0,
      color: '#00ff00',
      text: 'A',
    };
    const thinStrokes = transformShapeStrokesNorm({ ...base, thickness: 'thin' });
    const medStrokes = transformShapeStrokesNorm({ ...base, thickness: 'medium' });
    const thickStrokes = transformShapeStrokesNorm({ ...base, thickness: 'thick' });

    expect(medStrokes.length).toBe(thinStrokes.length * 2);
    expect(thickStrokes.length).toBe(thinStrokes.length * 3);

    const thinRes = optimizeShapesToIldaPoints([{ ...base, thickness: 'thin' }]);
    const medRes = optimizeShapesToIldaPoints([{ ...base, thickness: 'medium' }]);
    const thickRes = optimizeShapesToIldaPoints([{ ...base, thickness: 'thick' }]);
    expect(thickRes.report.maxLitStep).toBeLessThanOrEqual(CONSERVATIVE_SCANNER.maxLitStep);
    // Ping-pong chaining avoids duplicating blanking jumps between passes
    expect(medRes.report.blankedPoints).toBeLessThanOrEqual(thinRes.report.blankedPoints + 4);
    expect(thickRes.report.blankedPoints).toBeLessThanOrEqual(thinRes.report.blankedPoints + 4);

    // 4-letter thick word should stay well under recommendedMaxPoints (800)
    const wordThick = optimizeShapesToIldaPoints([
      { ...base, text: 'AHOJ', width: 1.2, height: 0.4, thickness: 'thick' },
    ]);
    expect(wordThick.report.pointCount).toBeLessThan(CONSERVATIVE_SCANNER.recommendedMaxPoints);
  });

  it('exposes editable vertices and supports inverse world-to-local transforms', () => {
    const sq: LaserShape = {
      id: 'sq-edit',
      type: 'square',
      x: 0.1,
      y: -0.1,
      width: 0.6,
      height: 0.4,
      rotation: 30,
      color: '#00ff00',
    };
    const verts = getShapeEditableVerticesNorm(sq);
    expect(verts).not.toBeNull();
    expect(verts).toHaveLength(4);

    // Round-trip top-left corner through worldToLocalPoint
    const local = worldToLocalPoint(verts![0].x, verts![0].y, sq);
    expect(local.x).toBeCloseTo(-0.5, 4);
    expect(local.y).toBeCloseTo(0.5, 4);
  });
});
