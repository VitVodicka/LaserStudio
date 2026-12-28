import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Circle,
  Download,
  FilePlus,
  Minus,
  MousePointer,
  Pencil,
  Play,
  Redo2,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Square,
  SquarePause,
  Star,
  Trash2,
  Triangle,
  Type,
  Undo2,
} from 'lucide-react';
import {
  applyAnimationAtPhase,
  buildAnimatedIldaFrames,
  hasAnyAnimation,
} from './ilda/animator';
import { encodeIldaFormat5, sanitize83Filename } from './ilda/exporter';
import {
  getEditableLocalVertices,
  getShapeEditableVerticesNorm,
  isPointNearShape,
  optimizeShapesToIldaPoints,
  transformShapeStrokesNorm,
  worldToLocalPoint,
} from './ilda/optimizer';
import {
  AnimationSettings,
  ColorAnimMode,
  DEFAULT_ANIMATION,
  LaserShape,
  MoveAnimMode,
  NormPoint,
  ShapeType,
  StrokeThickness,
} from './ilda/types';

declare global {
  interface Window {
    laserApi?: {
      saveIld: (
        defaultName: string,
        bytes: Uint8Array
      ) => Promise<{ saved: boolean; filePath?: string }>;
      writeAutosave: (jsonStr: string) => Promise<boolean>;
      readAutosave: () => Promise<string | null>;
    };
  }
}

const COLORS = [
  { name: 'Zelená', hex: '#00ff00' },
  { name: 'Červená', hex: '#ff0000' },
  { name: 'Modrá', hex: '#0066ff' },
  { name: 'Žlutá', hex: '#ffff00' },
  { name: 'Tyrkysová', hex: '#00ffff' },
  { name: 'Fialová', hex: '#ff00ff' },
  { name: 'Bílá', hex: '#ffffff' },
];

const CANVAS_SIZE = 600;
const AUTOSAVE_KEY = 'laser_studio_autosave_v2';

type Tool = 'select' | ShapeType;

const THICKNESS_OPTIONS: { value: StrokeThickness; label: string }[] = [
  { value: 'thin', label: 'Slabý' },
  { value: 'medium', label: 'Střední' },
  { value: 'thick', label: 'Silný' },
];

const HANDLE_HIT_RADIUS = 0.06;

const TOOL_HINTS: Record<Tool, string> = {
  select:
    'Klikněte na obrys tvaru nebo na text a přesuňte ho. Modré body lze tahat pro úpravu tvaru.',
  freehand: 'Držte levé tlačítko myši a kreslete libovolnou čáru od ruky.',
  line: 'Klikněte na plátno a tažením nakreslete rovnou čáru.',
  square: 'Klikněte na plátno a tažením nakreslete čtverec nebo obdélník.',
  circle: 'Klikněte na plátno a tažením nakreslete kruh.',
  triangle: 'Klikněte na plátno a tažením nakreslete trojúhelník.',
  star: 'Klikněte na plátno a tažením nakreslete hvězdu.',
  text: 'Klikněte na plátno pro vložení textu. Text pak upravíte vpravo.',
};

function makeId(): string {
  return Math.random().toString(36).slice(2, 10);
}

function normToPx(nx: number, ny: number): { px: number; py: number } {
  const half = CANVAS_SIZE / 2;
  return {
    px: half + nx * half,
    py: half - ny * half,
  };
}

function pxToNorm(px: number, py: number): { nx: number; ny: number } {
  const half = CANVAS_SIZE / 2;
  return {
    nx: Math.max(-0.95, Math.min(0.95, (px - half) / half)),
    ny: Math.max(-0.95, Math.min(0.95, (half - py) / half)),
  };
}

export default function App() {
  const [shapes, setShapes] = useState<LaserShape[]>([
    {
      id: 'initial-sq',
      type: 'square',
      x: 0,
      y: 0,
      width: 0.7,
      height: 0.7,
      rotation: 0,
      color: '#00ff00',
    },
  ]);
  const [anim, setAnim] = useState<AnimationSettings>(DEFAULT_ANIMATION);
  const [history, setHistory] = useState<LaserShape[][]>([]);
  const [redoStack, setRedoStack] = useState<LaserShape[][]>([]);
  const [selectedId, setSelectedId] = useState<string | null>('initial-sq');
  const [tool, setTool] = useState<Tool>('select');
  const [activeColor, setActiveColor] = useState<string>('#00ff00');
  const [isPreviewPlaying, setIsPreviewPlaying] = useState<boolean>(true);
  const [showPoints, setShowPoints] = useState<boolean>(false);
  const [autosaveStatus, setAutosaveStatus] = useState<string>('Automaticky uloženo');
  const [exportOpen, setExportOpen] = useState<boolean>(false);
  const [exportName, setExportName] = useState<string>('001');
  const [exportFeedback, setExportFeedback] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const dragRef = useRef<{
    mode: 'draw' | 'freehand' | 'move' | 'vertex';
    startNx: number;
    startNy: number;
    origShape?: LaserShape;
    rawPoints?: NormPoint[];
    vertexIndex?: number;
  } | null>(null);
  const [draftShape, setDraftShape] = useState<LaserShape | null>(null);
  const previewPhaseRef = useRef<number>(0);
  const previewBeamIdxRef = useRef<number>(0);

  // Load autosave on startup
  useEffect(() => {
    (async () => {
      try {
        let saved: string | null = null;
        if (window.laserApi) {
          saved = await window.laserApi.readAutosave();
        } else {
          saved = localStorage.getItem(AUTOSAVE_KEY);
        }
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed.shapes)) {
            setShapes(parsed.shapes);
            setSelectedId(parsed.shapes[0]?.id ?? null);
          }
          if (parsed.anim && typeof parsed.anim === 'object') {
            setAnim({ ...DEFAULT_ANIMATION, ...parsed.anim });
          }
        }
      } catch {
        // Ignore corrupt autosave
      }
    })();
  }, []);

  // Auto-save whenever shapes or animation change
  useEffect(() => {
    const payload = JSON.stringify({ shapes, anim, updatedAt: Date.now() });
    localStorage.setItem(AUTOSAVE_KEY, payload);
    if (window.laserApi) {
      window.laserApi.writeAutosave(payload).catch(() => {});
    }
    setAutosaveStatus('Automaticky uloženo');
  }, [shapes, anim]);

  const commitShapes = useCallback(
    (nextShapes: LaserShape[]) => {
      setHistory((prev) => [...prev.slice(-30), shapes]);
      setRedoStack([]);
      setShapes(nextShapes);
    },
    [shapes]
  );

  const handleUndo = () => {
    if (history.length === 0) return;
    const prev = history[history.length - 1];
    setRedoStack((r) => [...r, shapes]);
    setHistory((h) => h.slice(0, -1));
    setShapes(prev);
    setSelectedId(prev[0]?.id ?? null);
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setHistory((h) => [...h, shapes]);
    setRedoStack((r) => r.slice(0, -1));
    setShapes(next);
    setSelectedId(next[0]?.id ?? null);
  };

  const handleNew = () => {
    commitShapes([]);
    setAnim(DEFAULT_ANIMATION);
    setSelectedId(null);
  };

  const handleAddText = () => {
    const txt: LaserShape = {
      id: makeId(),
      type: 'text',
      x: 0,
      y: 0,
      width: 1.2,
      height: 0.4,
      rotation: 0,
      color: activeColor,
      text: 'AHOJ',
    };
    commitShapes([...shapes, txt]);
    setSelectedId(txt.id);
    setTool('select');
  };

  const handleDeleteSelected = useCallback(() => {
    if (!selectedId) return;
    const next = shapes.filter((s) => s.id !== selectedId);
    commitShapes(next);
    setSelectedId(next[0]?.id ?? null);
  }, [selectedId, shapes, commitShapes]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Delete') return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (selectedId) {
        e.preventDefault();
        handleDeleteSelected();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedId, handleDeleteSelected]);

  const selectedShape = useMemo(
    () => shapes.find((s) => s.id === selectedId) ?? null,
    [shapes, selectedId]
  );

  const updateSelected = (patch: Partial<LaserShape>) => {
    if (!selectedId) return;
    setShapes((prev) =>
      prev.map((s) => (s.id === selectedId ? { ...s, ...patch } : s))
    );
  };

  const animatedExport = useMemo(
    () => buildAnimatedIldaFrames(shapes, anim, 'OBRAZ', 24),
    [shapes, anim]
  );
  const report = animatedExport.worstReport;
  const animated = hasAnyAnimation(anim);

  // Canvas render loop (supports live animation preview + laser beam trace)
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();

    const render = (now: number) => {
      const dt = Math.min(0.1, (now - lastTime) / 1000);
      lastTime = now;

      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);

      // Subtle grid
      ctx.strokeStyle = '#111827';
      ctx.lineWidth = 1;
      for (let i = 1; i < 8; i++) {
        const p = (CANVAS_SIZE / 8) * i;
        ctx.beginPath();
        ctx.moveTo(p, 0);
        ctx.lineTo(p, CANVAS_SIZE);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, p);
        ctx.lineTo(CANVAS_SIZE, p);
        ctx.stroke();
      }

      // Center crosshairs
      ctx.strokeStyle = '#1e293b';
      ctx.beginPath();
      ctx.moveTo(CANVAS_SIZE / 2, 0);
      ctx.lineTo(CANVAS_SIZE / 2, CANVAS_SIZE);
      ctx.moveTo(0, CANVAS_SIZE / 2);
      ctx.lineTo(CANVAS_SIZE, CANVAS_SIZE / 2);
      ctx.stroke();

      let displayShapes: LaserShape[] | null = shapes;
      if (isPreviewPlaying && animated && !draftShape) {
        previewPhaseRef.current = (previewPhaseRef.current + dt * 0.35) % 1;
        displayShapes = applyAnimationAtPhase(shapes, anim, previewPhaseRef.current);
      }

      const allToDraw = draftShape
        ? [...(displayShapes ?? []), draftShape]
        : displayShapes ?? [];

      for (const s of allToDraw) {
        const strokes = transformShapeStrokesNorm(s);
        ctx.save();
        ctx.strokeStyle = s.color;
        ctx.shadowColor = s.color;
        ctx.shadowBlur = 12;
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        for (const stroke of strokes) {
          if (stroke.length < 2) continue;
          ctx.beginPath();
          const p0 = normToPx(stroke[0].x, stroke[0].y);
          ctx.moveTo(p0.px, p0.py);
          for (let i = 1; i < stroke.length; i++) {
            const pi = normToPx(stroke[i].x, stroke[i].y);
            ctx.lineTo(pi.px, pi.py);
          }
          ctx.stroke();
        }
        ctx.restore();

        // Selection outline (only when not playing full animation)
        if (s.id === selectedId && !draftShape && !(isPreviewPlaying && animated)) {
          const corners = [
            { x: -s.width / 2, y: s.height / 2 },
            { x: s.width / 2, y: s.height / 2 },
            { x: s.width / 2, y: -s.height / 2 },
            { x: -s.width / 2, y: -s.height / 2 },
          ].map((c) => {
            const rad = (s.rotation * Math.PI) / 180;
            const rx = s.x + c.x * Math.cos(rad) - c.y * Math.sin(rad);
            const ry = s.y + c.x * Math.sin(rad) + c.y * Math.cos(rad);
            return normToPx(rx, ry);
          });
          ctx.save();
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 1.5;
          ctx.setLineDash([6, 4]);
          ctx.beginPath();
          ctx.moveTo(corners[0].px, corners[0].py);
          for (let i = 1; i < corners.length; i++) {
            ctx.lineTo(corners[i].px, corners[i].py);
          }
          ctx.closePath();
          ctx.stroke();
          ctx.restore();

          // Draggable vertex handles for polygonal shapes (square, triangle, line, star)
          const editableVerts = getShapeEditableVerticesNorm(s);
          if (editableVerts && tool === 'select') {
            ctx.save();
            for (const vp of editableVerts) {
              const { px, py } = normToPx(vp.x, vp.y);
              ctx.fillStyle = '#0f172a';
              ctx.strokeStyle = '#38bdf8';
              ctx.lineWidth = 2.5;
              ctx.beginPath();
              ctx.arc(px, py, 6.5, 0, Math.PI * 2);
              ctx.fill();
              ctx.stroke();
              ctx.fillStyle = '#e0f2fe';
              ctx.beginPath();
              ctx.arc(px, py, 2.2, 0, Math.PI * 2);
              ctx.fill();
            }
            ctx.restore();
          }
        }
      }

      // Compute current frame ILDA points for beam / points overlay
      if (showPoints || isPreviewPlaying) {
        const { points } = optimizeShapesToIldaPoints(displayShapes ?? []);
        if (showPoints) {
          for (const pt of points) {
            const { px, py } = normToPx(pt.x / 32767, pt.y / 32767);
            ctx.fillStyle = pt.blanked
              ? 'rgba(148, 163, 184, 0.35)'
              : `rgb(${pt.r}, ${pt.g}, ${pt.b})`;
            ctx.beginPath();
            ctx.arc(px, py, pt.blanked ? 2 : 3, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        if (isPreviewPlaying && points.length > 0) {
          previewBeamIdxRef.current =
            (previewBeamIdxRef.current + 4) % points.length;
          const pt = points[previewBeamIdxRef.current];
          const { px, py } = normToPx(pt.x / 32767, pt.y / 32767);
          if (!pt.blanked) {
            ctx.save();
            ctx.fillStyle = '#ffffff';
            ctx.shadowColor = `rgb(${pt.r}, ${pt.g}, ${pt.b})`;
            ctx.shadowBlur = 18;
            ctx.beginPath();
            ctx.arc(px, py, 5.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
        }
      }

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [shapes, anim, animated, draftShape, selectedId, showPoints, isPreviewPlaying, tool]);

  const getCanvasNorm = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const scaleX = CANVAS_SIZE / rect.width;
    const scaleY = CANVAS_SIZE / rect.height;
    const px = (e.clientX - rect.left) * scaleX;
    const py = (e.clientY - rect.top) * scaleY;
    return pxToNorm(px, py);
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const { nx, ny } = getCanvasNorm(e);

    if (tool === 'text') {
      const txt: LaserShape = {
        id: makeId(),
        type: 'text',
        x: nx,
        y: ny,
        width: 1.0,
        height: 0.35,
        rotation: 0,
        color: activeColor,
        text: 'AHOJ',
      };
      commitShapes([...shapes, txt]);
      setSelectedId(txt.id);
      setTool('select');
      return;
    }

    if (tool === 'freehand') {
      const rawPoints = [{ x: nx, y: ny }];
      dragRef.current = {
        mode: 'freehand',
        startNx: nx,
        startNy: ny,
        rawPoints,
      };
      setDraftShape({
        id: 'draft',
        type: 'freehand',
        x: nx,
        y: ny,
        width: 1,
        height: 1,
        rotation: 0,
        color: activeColor,
        points: [{ x: 0, y: 0 }],
      });
      return;
    }

    if (tool !== 'select') {
      dragRef.current = { mode: 'draw', startNx: nx, startNy: ny };
      setDraftShape({
        id: 'draft',
        type: tool,
        x: nx,
        y: ny,
        width: 0.05,
        height: 0.05,
        rotation: 0,
        color: activeColor,
      });
      return;
    }

    // 1. Check draggable vertex handles of the currently selected shape first
    if (selectedShape && !(isPreviewPlaying && animated)) {
      const vertsNorm = getShapeEditableVerticesNorm(selectedShape);
      if (vertsNorm) {
        let bestIdx = -1;
        let bestDist = HANDLE_HIT_RADIUS;
        for (let i = 0; i < vertsNorm.length; i++) {
          const d = Math.hypot(nx - vertsNorm[i].x, ny - vertsNorm[i].y);
          if (d <= bestDist) {
            bestDist = d;
            bestIdx = i;
          }
        }
        if (bestIdx !== -1) {
          dragRef.current = {
            mode: 'vertex',
            startNx: nx,
            startNy: ny,
            origShape: {
              ...selectedShape,
              points: selectedShape.points?.map((p) => ({ ...p })),
            },
            vertexIndex: bestIdx,
          };
          return;
        }
      }
    }

    // 2. Hollow hit-test: clicking inside a square/circle/triangle/star does NOT select it,
    // so text or other shapes placed inside can be clicked and selected freely.
    const hit = [...shapes].reverse().find((s) => isPointNearShape(nx, ny, s));

    if (hit) {
      setSelectedId(hit.id);
      setActiveColor(hit.color);
      dragRef.current = {
        mode: 'move',
        startNx: nx,
        startNy: ny,
        origShape: { ...hit },
      };
    } else {
      setSelectedId(null);
    }
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!dragRef.current) return;
    const { nx, ny } = getCanvasNorm(e);
    const drag = dragRef.current;

    if (drag.mode === 'freehand' && drag.rawPoints) {
      const last = drag.rawPoints[drag.rawPoints.length - 1];
      if (Math.hypot(nx - last.x, ny - last.y) < 0.015) return;
      drag.rawPoints.push({ x: nx, y: ny });

      const xs = drag.rawPoints.map((p) => p.x);
      const ys = drag.rawPoints.map((p) => p.y);
      const minX = Math.min(...xs);
      const maxX = Math.max(...xs);
      const minY = Math.min(...ys);
      const maxY = Math.max(...ys);
      const cx = (minX + maxX) / 2;
      const cy = (minY + maxY) / 2;
      const w = Math.max(0.05, maxX - minX);
      const h = Math.max(0.05, maxY - minY);

      setDraftShape({
        id: 'draft',
        type: 'freehand',
        x: cx,
        y: cy,
        width: w,
        height: h,
        rotation: 0,
        color: activeColor,
        points: drag.rawPoints.map((p) => ({
          x: (p.x - cx) / w,
          y: (p.y - cy) / h,
        })),
      });
    } else if (drag.mode === 'draw' && draftShape) {
      const cx = (drag.startNx + nx) / 2;
      const cy = (drag.startNy + ny) / 2;
      const w = Math.max(0.08, Math.abs(nx - drag.startNx));
      const h = Math.max(0.08, Math.abs(ny - drag.startNy));
      if (draftShape.type === 'line') {
        const dx = nx - drag.startNx;
        const dy = ny - drag.startNy;
        const len = Math.max(0.08, Math.hypot(dx, dy));
        const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
        setDraftShape({
          ...draftShape,
          x: cx,
          y: cy,
          width: len,
          height: 0.1,
          rotation: angle,
        });
      } else {
        setDraftShape({
          ...draftShape,
          x: cx,
          y: cy,
          width: w,
          height: h,
        });
      }
    } else if (drag.mode === 'vertex' && drag.origShape && drag.vertexIndex !== undefined) {
      const orig = drag.origShape;
      const editable = getEditableLocalVertices(orig);
      if (!editable) return;
      const localPt = worldToLocalPoint(nx, ny, orig);
      const nextPoints = editable.vertices.map((p, idx) =>
        idx === drag.vertexIndex ? localPt : { x: p.x, y: p.y }
      );
      setShapes((prev) =>
        prev.map((s) =>
          s.id === orig.id
            ? { ...s, points: nextPoints, closed: editable.closed }
            : s
        )
      );
    } else if (drag.mode === 'move' && drag.origShape) {
      const dx = nx - drag.startNx;
      const dy = ny - drag.startNy;
      const nextX = Math.max(-0.9, Math.min(0.9, drag.origShape.x + dx));
      const nextY = Math.max(-0.9, Math.min(0.9, drag.origShape.y + dy));
      setShapes((prev) =>
        prev.map((s) =>
          s.id === drag.origShape!.id ? { ...s, x: nextX, y: nextY } : s
        )
      );
    }
  };

  const handleMouseUp = () => {
    if (!dragRef.current) return;
    const drag = dragRef.current;
    dragRef.current = null;

    if ((drag.mode === 'draw' || drag.mode === 'freehand') && draftShape) {
      const validFreehand =
        draftShape.type !== 'freehand' || (draftShape.points?.length ?? 0) >= 2;
      if (validFreehand && (draftShape.width >= 0.08 || draftShape.height >= 0.08)) {
        const finalized: LaserShape = { ...draftShape, id: makeId() };
        commitShapes([...shapes, finalized]);
        setSelectedId(finalized.id);
        setTool('select');
      }
      setDraftShape(null);
    } else if ((drag.mode === 'move' || drag.mode === 'vertex') && drag.origShape) {
      setHistory((prev) => [
        ...prev.slice(-30),
        shapes.map((s) => (s.id === drag.origShape!.id ? drag.origShape! : s)),
      ]);
      setRedoStack([]);
    }
  };

  const sanitizedFilename = useMemo(
    () => sanitize83Filename(exportName),
    [exportName]
  );

  const handleExportConfirm = async () => {
    const frameName = sanitizedFilename.replace(/\.ild$/i, '');
    const { frames } = buildAnimatedIldaFrames(shapes, anim, frameName, 24);
    const binary = encodeIldaFormat5(frames);

    if (window.laserApi) {
      const res = await window.laserApi.saveIld(sanitizedFilename, binary);
      if (res.saved) {
        setExportFeedback(`Uloženo: ${res.filePath}`);
        setTimeout(() => {
          setExportOpen(false);
          setExportFeedback(null);
        }, 1200);
      }
    } else {
      const blob = new Blob([new Uint8Array(binary)], {
        type: 'application/octet-stream',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = sanitizedFilename;
      a.click();
      URL.revokeObjectURL(url);
      setExportFeedback(`Staženo: ${sanitizedFilename}`);
      setTimeout(() => {
        setExportOpen(false);
        setExportFeedback(null);
      }, 1200);
    }
  };

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-left">
          <span className="brand">Laserový editor</span>
          <button className="btn" onClick={handleNew} title="Smazat plátno a začít znovu">
            <FilePlus size={18} /> Nový
          </button>
          <button
            className="btn"
            onClick={handleUndo}
            disabled={history.length === 0}
            title="Vrátit poslední krok"
          >
            <Undo2 size={18} /> Zpět
          </button>
          <button
            className="btn"
            onClick={handleRedo}
            disabled={redoStack.length === 0}
            title="Znovu provést krok"
          >
            <Redo2 size={18} /> Vpřed
          </button>
        </div>

        <div className="topbar-right">
          <span className="autosave-badge">
            <CheckCircle2 size={16} /> {autosaveStatus}
          </span>
          <button
            className="btn btn-primary"
            onClick={() => setExportOpen(true)}
            disabled={shapes.length === 0}
          >
            <Download size={20} /> Exportovat (.ild)
          </button>
        </div>
      </header>

      <main className="workspace">
        <aside className="panel">
          <div>
            <h2 className="panel-title">Nástroje kreslení</h2>
            <div className="tool-stack">
              <button
                className={`btn btn-tool ${tool === 'select' ? 'active' : ''}`}
                onClick={() => setTool('select')}
              >
                <MousePointer size={18} /> Výběr a posun
              </button>
              <button
                className={`btn btn-tool ${tool === 'freehand' ? 'active' : ''}`}
                onClick={() => setTool('freehand')}
              >
                <Pencil size={18} /> Kreslení od ruky
              </button>
              <button
                className={`btn btn-tool ${tool === 'line' ? 'active' : ''}`}
                onClick={() => setTool('line')}
              >
                <Minus size={18} /> Čára
              </button>
              <button
                className={`btn btn-tool ${tool === 'square' ? 'active' : ''}`}
                onClick={() => setTool('square')}
              >
                <Square size={18} /> Čtverec / Obdélník
              </button>
              <button
                className={`btn btn-tool ${tool === 'circle' ? 'active' : ''}`}
                onClick={() => setTool('circle')}
              >
                <Circle size={18} /> Kruh
              </button>
              <button
                className={`btn btn-tool ${tool === 'triangle' ? 'active' : ''}`}
                onClick={() => setTool('triangle')}
              >
                <Triangle size={18} /> Trojúhelník
              </button>
              <button
                className={`btn btn-tool ${tool === 'star' ? 'active' : ''}`}
                onClick={() => setTool('star')}
              >
                <Star size={18} /> Hvězda
              </button>
              <button
                className={`btn btn-tool ${tool === 'text' ? 'active' : ''}`}
                onClick={handleAddText}
              >
                <Type size={18} /> Přidat text
              </button>
              <button
                className="btn btn-tool btn-danger"
                onClick={handleDeleteSelected}
                disabled={!selectedShape}
              >
                <Trash2 size={18} /> Smazat vybraný
              </button>
            </div>
          </div>

          <div>
            <h2 className="panel-title">Barva laseru</h2>
            <div className="color-grid">
              {COLORS.map((c) => (
                <button
                  key={c.hex}
                  className={`color-btn ${activeColor === c.hex ? 'active' : ''}`}
                  onClick={() => {
                    setActiveColor(c.hex);
                    if (selectedId) {
                      updateSelected({ color: c.hex });
                    }
                  }}
                >
                  <span className="color-dot" style={{ backgroundColor: c.hex }} />
                  {c.name}
                </button>
              ))}
              <label className="custom-color-label">
                <span>Vlastní barva</span>
                <input
                  type="color"
                  value={activeColor}
                  onChange={(e) => {
                    setActiveColor(e.target.value);
                    if (selectedId) updateSelected({ color: e.target.value });
                  }}
                />
              </label>
            </div>
          </div>
        </aside>

        <section className="canvas-area">
          <div className="canvas-hint">{TOOL_HINTS[tool]}</div>
          <canvas
            ref={canvasRef}
            width={CANVAS_SIZE}
            height={CANVAS_SIZE}
            className="laser-canvas"
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onMouseLeave={handleMouseUp}
          />
        </section>

        <aside className="panel panel-right">
          <div>
            <h2 className="panel-title">Náhled laseru</h2>
            <div className="card">
              <button
                className={`btn ${isPreviewPlaying ? 'active' : ''}`}
                onClick={() => setIsPreviewPlaying((v) => !v)}
              >
                {isPreviewPlaying ? (
                  <>
                    <SquarePause size={18} /> Pozastavit náhled
                  </>
                ) : (
                  <>
                    <Play size={18} /> Přehrát náhled
                  </>
                )}
              </button>
              <label className="toggle-row" style={{ fontWeight: 400 }}>
                <span>Zobrazit body skeneru</span>
                <input
                  type="checkbox"
                  checked={showPoints}
                  onChange={(e) => setShowPoints(e.target.checked)}
                />
              </label>
            </div>
          </div>

          {selectedShape && (
            <div>
              <h2 className="panel-title">Úprava vybraného tvaru</h2>
              <div className="card">
                {selectedShape.type === 'text' && (
                  <div className="slider-group">
                    <span>Nápis (podporuje i háčky a čárky):</span>
                    <input
                      className="input-text"
                      style={{ fontSize: 15, padding: '8px 10px' }}
                      value={selectedShape.text ?? ''}
                      maxLength={24}
                      onChange={(e) => updateSelected({ text: e.target.value })}
                    />
                  </div>
                )}
                {selectedShape.type === 'text' ? (
                  <>
                    <div className="slider-group">
                      <span>
                        Velikost textu: {Math.round(selectedShape.height * 100)} %
                      </span>
                      <input
                        type="range"
                        min={0.08}
                        max={1.2}
                        step={0.02}
                        value={selectedShape.height}
                        onChange={(e) => {
                          const h = parseFloat(e.target.value);
                          const ratio =
                            selectedShape.height > 0
                              ? selectedShape.width / selectedShape.height
                              : 3;
                          updateSelected({
                            height: h,
                            width: Math.max(0.1, Math.min(1.85, h * ratio)),
                          });
                        }}
                      />
                    </div>
                    <div className="slider-group">
                      <span>
                        Šířka textu: {Math.round(selectedShape.width * 100)} %
                      </span>
                      <input
                        type="range"
                        min={0.15}
                        max={1.85}
                        step={0.05}
                        value={selectedShape.width}
                        onChange={(e) =>
                          updateSelected({ width: parseFloat(e.target.value) })
                        }
                      />
                    </div>
                  </>
                ) : (
                  <div className="slider-group">
                    <span>
                      Zvětšení: {Math.round(selectedShape.width * 100)} %
                    </span>
                    <input
                      type="range"
                      min={0.1}
                      max={1.8}
                      step={0.05}
                      value={selectedShape.width}
                      onChange={(e) => {
                        const v = parseFloat(e.target.value);
                        const ratio =
                          selectedShape.width > 0
                            ? selectedShape.height / selectedShape.width
                            : 1;
                        updateSelected({
                          width: v,
                          height: Math.max(0.08, Math.min(1.8, v * ratio)),
                        });
                      }}
                    />
                  </div>
                )}
                <div className="slider-group">
                  <span>Tloušťka čáry:</span>
                  <div style={{ display: 'flex', gap: 6 }}>
                    {THICKNESS_OPTIONS.map((opt) => {
                      const active = (selectedShape.thickness ?? 'thin') === opt.value;
                      return (
                        <button
                          key={opt.value}
                          className={`btn ${active ? 'active' : ''}`}
                          style={{ flex: 1, padding: '6px 8px', fontSize: 13 }}
                          onClick={() => updateSelected({ thickness: opt.value })}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="slider-group">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span>Otočení: {Math.round(selectedShape.rotation)}°</span>
                    <button
                      className="btn"
                      style={{ padding: '4px 8px', fontSize: 12 }}
                      onClick={() => updateSelected({ rotation: 0 })}
                    >
                      <RotateCcw size={12} /> 0°
                    </button>
                  </div>
                  <input
                    type="range"
                    min={-180}
                    max={180}
                    step={5}
                    value={selectedShape.rotation}
                    onChange={(e) =>
                      updateSelected({ rotation: parseInt(e.target.value, 10) })
                    }
                  />
                </div>
                {selectedShape.points && selectedShape.type !== 'freehand' && (
                  <button
                    className="btn"
                    style={{ width: '100%', fontSize: 12, padding: '6px 10px' }}
                    onClick={() =>
                      updateSelected({ points: undefined, closed: undefined })
                    }
                  >
                    <RotateCcw size={13} /> Resetovat upravené body
                  </button>
                )}
              </div>
            </div>
          )}

          <div>
            <h2 className="panel-title">Animace</h2>
            <div className="card">
              <button
                className={`btn ${!animated ? 'active' : ''}`}
                style={{ width: '100%', fontSize: 13, padding: '8px 10px' }}
                onClick={() => setAnim(DEFAULT_ANIMATION)}
              >
                Fixně na místě (bez animací)
              </button>

              <div className="slider-group">
                <span>Pohyb:</span>
                <select
                  className="select-input"
                  value={anim.moveMode}
                  onChange={(e) =>
                    setAnim((a) => ({
                      ...a,
                      moveMode: e.target.value as MoveAnimMode,
                    }))
                  }
                >
                  <option value="none">Bez pohybu</option>
                  <option value="horizontal">Vlevo ↔ Vpravo</option>
                  <option value="vertical">Nahoru ↕ Dolů</option>
                  <option value="circle">Kroužení v kruhu</option>
                </select>
              </div>

              <label className="toggle-row">
                <span>Rotace</span>
                <input
                  type="checkbox"
                  checked={anim.rotateEnabled}
                  onChange={(e) =>
                    setAnim((a) => ({ ...a, rotateEnabled: e.target.checked }))
                  }
                />
              </label>
              {anim.rotateEnabled && (
                <div className="slider-group">
                  <span>Rychlost rotace: {anim.rotateSpeed}</span>
                  <input
                    type="range"
                    min={-4}
                    max={4}
                    step={1}
                    value={anim.rotateSpeed}
                    onChange={(e) =>
                      setAnim((a) => ({
                        ...a,
                        rotateSpeed: parseInt(e.target.value, 10),
                      }))
                    }
                  />
                </div>
              )}

              <label className="toggle-row">
                <span>Zoom (pulzování)</span>
                <input
                  type="checkbox"
                  checked={anim.zoomEnabled}
                  onChange={(e) =>
                    setAnim((a) => ({ ...a, zoomEnabled: e.target.checked }))
                  }
                />
              </label>

              <label className="toggle-row">
                <span>Blikání (strobo)</span>
                <input
                  type="checkbox"
                  checked={anim.blinkEnabled}
                  onChange={(e) =>
                    setAnim((a) => ({ ...a, blinkEnabled: e.target.checked }))
                  }
                />
              </label>

              <div className="slider-group">
                <span>Změna barvy:</span>
                <select
                  className="select-input"
                  value={anim.colorMode}
                  onChange={(e) =>
                    setAnim((a) => ({
                      ...a,
                      colorMode: e.target.value as ColorAnimMode,
                    }))
                  }
                >
                  <option value="none">Stálá barva</option>
                  <option value="rainbow">Plynulá duha</option>
                  <option value="pulse">Střídání barev</option>
                </select>
              </div>
            </div>
          </div>

          <div>
            <h2 className="panel-title">Bezpečnost (BeamZ 20 kpps)</h2>
            <div className="card">
              <div
                className={`status-pill ${
                  report.status === 'ok'
                    ? 'status-ok'
                    : report.status === 'warning'
                    ? 'status-warning'
                    : 'status-danger'
                }`}
              >
                {report.status === 'ok' ? (
                  <ShieldCheck size={18} />
                ) : (
                  <ShieldAlert size={18} />
                )}
                {report.status === 'ok'
                  ? 'Bezpečné pro laser'
                  : report.status === 'warning'
                  ? 'Na hraně skeneru'
                  : 'Pozor — moc bodů'}
              </div>
              <div className="stat-row">
                <span>Bodů na snímek:</span>
                <strong>{report.pointCount}</strong>
              </div>
              <div className="stat-row">
                <span>Snímků v souboru:</span>
                <strong>{animated ? 24 : 1}</strong>
              </div>
              <div className="stat-row">
                <span>Odhad při 20 kpps:</span>
                <strong>{report.estimatedFpsAt20Kpps} FPS</strong>
              </div>
              {report.warnings.map((w, i) => (
                <div key={i} style={{ fontSize: 13, color: '#fca5a5' }}>
                  {w}
                </div>
              ))}
            </div>
          </div>
        </aside>
      </main>

      {exportOpen && (
        <div className="modal-backdrop">
          <div className="modal">
            <h2>Exportovat na SD kartu (.ild)</h2>
            <p style={{ margin: 0, fontSize: 14, color: '#cbd5e1' }}>
              Laser BeamZ Phoenix 3000 vyžaduje krátký název (max. 8 znaků bez háčků a mezer),
              např. <strong>001</strong> nebo <strong>OBRAZ01</strong>.
            </p>
            <div>
              <label style={{ display: 'block', fontSize: 14, marginBottom: 6 }}>
                Název souboru:
              </label>
              <input
                className="input-text"
                value={exportName}
                onChange={(e) => setExportName(e.target.value)}
                maxLength={16}
                autoFocus
              />
              <div style={{ fontSize: 13, color: '#94a3b8', marginTop: 6 }}>
                Výsledný soubor: <strong style={{ color: '#38bdf8' }}>{sanitizedFilename}</strong>{' '}
                ({animated ? '24 snímků, animace' : '1 snímek'}, ILDA Formát 5)
              </div>
            </div>
            {exportFeedback && (
              <div className="autosave-badge">{exportFeedback}</div>
            )}
            <div className="modal-actions">
              <button className="btn" onClick={() => setExportOpen(false)}>
                Zrušit
              </button>
              <button className="btn btn-primary" onClick={handleExportConfirm}>
                <Download size={18} /> Uložit .ild soubor
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
