"use client";

/**
 * 全站鼠标轨迹「细长彩色弧线」流光画布
 *
 * 挂载在背景极光层内（pointer-events: none），监听 window 指针轨迹：
 * - 指针划过时留下细长顺滑、首尾尖细收束的彩色流光弧线
 * - 弧线沿轨迹呈现连续流动的多彩光谱渐变，中心伴随纤细高光灯丝
 * - 轨迹随时间自然漂移淡出；全部弧线消散后自动停止 rAF，零空闲开销
 */
import { useEffect, useRef } from "react";

interface TrailPoint {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  speed: number;
  hue: number;
}

interface TrailStroke {
  id: number;
  points: TrailPoint[];
}

interface Vec2 {
  x: number;
  y: number;
}

const MAX_STROKES = 8;
const MAX_POINTS_PER_STROKE = 140;
const MIN_POINT_DIST = 3;
const SUBDIVIDE_THRESHOLD = 10;
const SPLIT_DIST_THRESHOLD = 160;
const SPLIT_TIME_THRESHOLD_MS = 380;
const POINT_LIFE_SEC = 1.15;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function readIsDark(): boolean {
  if (typeof document === "undefined") return false;
  return document.documentElement.getAttribute("data-theme") === "dark";
}

function midPoint(a: Vec2, b: Vec2): Vec2 {
  return { x: (a.x + b.x) * 0.5, y: (a.y + b.y) * 0.5 };
}

function smoothCenterline(pts: TrailPoint[]): Vec2[] {
  const n = pts.length;
  let curr: Vec2[] = pts.map((p) => ({ x: p.x, y: p.y }));
  if (n < 3) return curr;

  for (let pass = 0; pass < 2; pass += 1) {
    const next: Vec2[] = new Array(n);
    next[0] = curr[0];
    next[n - 1] = curr[n - 1];
    for (let i = 1; i < n - 1; i += 1) {
      next[i] = {
        x: curr[i - 1].x * 0.25 + curr[i].x * 0.5 + curr[i + 1].x * 0.25,
        y: curr[i - 1].y * 0.25 + curr[i].y * 0.5 + curr[i + 1].y * 0.25,
      };
    }
    curr = next;
  }

  return curr;
}

function offsetEdge(pts: Vec2[], normals: Vec2[], offsets: number[]): Vec2[] {
  const edge: Vec2[] = new Array(pts.length);
  for (let i = 0; i < pts.length; i += 1) {
    edge[i] = {
      x: pts[i].x + normals[i].x * offsets[i],
      y: pts[i].y + normals[i].y * offsets[i],
    };
  }
  return edge;
}

function fillRibbonBand(
  ctx: CanvasRenderingContext2D,
  edgeA: Vec2[],
  edgeB: Vec2[],
  fillStyle: string,
  startIdx = 0,
  endIdx = edgeA.length - 1
): void {
  const end = Math.min(endIdx, edgeA.length - 1);
  const start = Math.max(0, startIdx);
  if (end - start < 1) return;

  ctx.beginPath();
  ctx.moveTo(edgeA[start].x, edgeA[start].y);
  for (let i = start + 1; i < end; i += 1) {
    const m = midPoint(edgeA[i], edgeA[i + 1]);
    ctx.quadraticCurveTo(edgeA[i].x, edgeA[i].y, m.x, m.y);
  }
  ctx.lineTo(edgeA[end].x, edgeA[end].y);
  ctx.lineTo(edgeB[end].x, edgeB[end].y);
  for (let i = end - 1; i >= start + 1; i -= 1) {
    const m = midPoint(edgeB[i], edgeB[i - 1]);
    ctx.quadraticCurveTo(edgeB[i].x, edgeB[i].y, m.x, m.y);
  }
  ctx.lineTo(edgeB[start].x, edgeB[start].y);
  ctx.closePath();
  ctx.fillStyle = fillStyle;
  ctx.fill();
}

export default function AuroraRippleCanvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return;
    }

    const scratchCanvas = document.createElement("canvas");
    const scratchCtx = scratchCanvas.getContext("2d");
    if (!scratchCtx) return;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    let isDark = readIsDark();

    const resize = () => {
      width = Math.max(1, window.innerWidth);
      height = Math.max(1, window.innerHeight);
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      scratchCanvas.width = canvas.width;
      scratchCanvas.height = canvas.height;
    };
    resize();

    const strokes: TrailStroke[] = [];
    let strokeSeq = 0;
    let rafId: number | null = null;
    let lastTickMs = performance.now();

    let lastRawX = -9999;
    let lastRawY = -9999;
    let lastMoveMs = 0;
    let hueCursor = 185;

    const pushPointToStroke = (stroke: TrailStroke, pt: TrailPoint) => {
      stroke.points.push(pt);
      if (stroke.points.length > MAX_POINTS_PER_STROKE) {
        stroke.points.shift();
      }
    };

    const drawStroke = (targetCtx: CanvasRenderingContext2D, stroke: TrailStroke): boolean => {
      const pts = stroke.points;
      const n = pts.length;
      if (n < 2) return false;

      const centerPts = smoothCenterline(pts);

      const rawNormals: Vec2[] = new Array(n);
      let lastNormal: Vec2 = { x: 0, y: 1 };
      for (let i = 0; i < n; i += 1) {
        const prev = centerPts[Math.max(0, i - 2)];
        const next = centerPts[Math.min(n - 1, i + 2)];
        const tx = next.x - prev.x;
        const ty = next.y - prev.y;
        const len = Math.hypot(tx, ty);
        if (len > 1e-4) {
          lastNormal = { x: -ty / len, y: tx / len };
        }
        rawNormals[i] = lastNormal;
      }

      const normals: Vec2[] = new Array(n);
      for (let i = 0; i < n; i += 1) {
        const nPrev = rawNormals[Math.max(0, i - 1)];
        const nCurr = rawNormals[i];
        const nNext = rawNormals[Math.min(n - 1, i + 1)];
        const sx = nPrev.x * 0.25 + nCurr.x * 0.5 + nNext.x * 0.25;
        const sy = nPrev.y * 0.25 + nCurr.y * 0.5 + nNext.y * 0.25;
        const sLen = Math.hypot(sx, sy);
        normals[i] = sLen > 1e-4 ? { x: sx / sLen, y: sy / sLen } : nCurr;
      }

      const halfW: number[] = new Array(n);
      let maxAlpha = 0;
      let maxHalfW = 0;

      for (let i = 0; i < n; i += 1) {
        const pt = pts[i];
        const p = clamp(pt.age / pt.life, 0, 1);

        // 首尾尖细收束，整体保持纤长流畅的弧线轮廓
        const headTaper = 0.28 + 0.72 * smoothstep(0, 1, (n - 1 - i) / Math.min(5, n - 1));
        const tailTaper = Math.pow(smoothstep(0, 1, i / Math.min(22, n - 1)), 1.15);
        const ageFade = Math.pow(1 - p, 1.35);
        const speedBoost = clamp(pt.speed / 1400, 0, 1);
        const baseHalf = 1.35 + speedBoost * 1.45;
        const hw = clamp(baseHalf * ageFade * headTaper * tailTaper, 0, 3.2);
        const ptAlpha =
          Math.pow(1 - p, 1.3) *
          smoothstep(0, 0.08, 1 - p) *
          smoothstep(0, 1, i / Math.min(14, n - 1));

        halfW[i] = hw;
        if (ptAlpha > maxAlpha) maxAlpha = ptAlpha;
        if (hw > maxHalfW) maxHalfW = hw;
      }

      if (maxAlpha <= 0.004 || maxHalfW <= 0.15) return false;

      const edgeAt = (scale: number, startIdx = 0, rampLen = 0) => {
        const offsets = new Array<number>(n);
        for (let i = 0; i < n; i += 1) {
          const ramp =
            rampLen > 0 && i >= startIdx
              ? smoothstep(0, 1, (i - startIdx) / rampLen)
              : 1;
          offsets[i] = halfW[i] * scale * ramp;
        }
        return offsetEdge(centerPts, normals, offsets);
      };

      const whiteAlpha = (a: number) =>
        `rgba(255, 255, 255, ${(a * maxAlpha).toFixed(4)})`;

      targetCtx.save();
      targetCtx.setTransform(1, 0, 0, 1, 0, 0);
      targetCtx.clearRect(0, 0, scratchCanvas.width, scratchCanvas.height);
      targetCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Pass 1：构建细长弧线 + 柔和外晕的纯白透明遮罩（内层分段尖端渐入，避免接缝）
      targetCtx.globalCompositeOperation = "source-over";
      fillRibbonBand(
        targetCtx,
        edgeAt(-2.45),
        edgeAt(2.45),
        whiteAlpha(isDark ? 0.16 : 0.13)
      );
      fillRibbonBand(
        targetCtx,
        edgeAt(-1.45),
        edgeAt(1.45),
        whiteAlpha(isDark ? 0.28 : 0.24)
      );
      fillRibbonBand(targetCtx, edgeAt(-1.0), edgeAt(1.0), whiteAlpha(0.45));

      const midSliceStart = Math.floor(n * 0.22);
      if (n - midSliceStart >= 3) {
        fillRibbonBand(
          targetCtx,
          edgeAt(-1.0, midSliceStart, 8),
          edgeAt(1.0, midSliceStart, 8),
          whiteAlpha(0.42),
          midSliceStart
        );
      }

      const headSliceStart = Math.floor(n * 0.45);
      if (n - headSliceStart >= 3) {
        fillRibbonBand(
          targetCtx,
          edgeAt(-1.0, headSliceStart, 8),
          edgeAt(1.0, headSliceStart, 8),
          whiteAlpha(0.48),
          headSliceStart
        );
      }

      // Pass 2：使用 source-atop 沿弧线注入连续无缝的多彩光谱渐变
      targetCtx.globalCompositeOperation = "source-atop";
      targetCtx.lineCap = "round";
      targetCtx.lineJoin = "round";
      targetCtx.lineWidth = maxHalfW * 6 + 10;

      const STEP = 4;
      const sat = isDark ? 96 : 92;
      const light = isDark ? 64 : 54;
      const toHsl = (h: number) =>
        `hsl(${(((h % 360) + 360) % 360).toFixed(1)}, ${sat}%, ${light}%)`;

      for (let i0 = 0; i0 < n - 1; i0 += STEP) {
        const i1 = Math.min(n - 1, i0 + STEP);
        const startPt =
          i0 === 0 ? centerPts[0] : midPoint(centerPts[i0], centerPts[i0 + 1]);
        const endPt =
          i1 < n - 1 ? midPoint(centerPts[i1], centerPts[i1 + 1]) : centerPts[n - 1];
        const h0 = i0 === 0 ? pts[0].hue : (pts[i0].hue + pts[i0 + 1].hue) * 0.5;
        const h1 =
          i1 < n - 1 ? (pts[i1].hue + pts[i1 + 1].hue) * 0.5 : pts[n - 1].hue;

        targetCtx.beginPath();
        targetCtx.moveTo(startPt.x, startPt.y);
        const kStart = i0 === 0 ? 1 : i0 + 1;
        const kEnd = Math.min(n - 2, i1);
        for (let k = kStart; k <= kEnd; k += 1) {
          const m = midPoint(centerPts[k], centerPts[k + 1]);
          targetCtx.quadraticCurveTo(centerPts[k].x, centerPts[k].y, m.x, m.y);
        }
        if (i1 === n - 1) {
          targetCtx.lineTo(centerPts[n - 1].x, centerPts[n - 1].y);
        }

        const gradDist = Math.hypot(endPt.x - startPt.x, endPt.y - startPt.y);
        if (gradDist >= 0.5) {
          const grad = targetCtx.createLinearGradient(
            startPt.x,
            startPt.y,
            endPt.x,
            endPt.y
          );
          grad.addColorStop(0, toHsl(h0));
          grad.addColorStop(0.5, toHsl((h0 + h1) * 0.5));
          grad.addColorStop(1, toHsl(h1));
          targetCtx.strokeStyle = grad;
        } else {
          targetCtx.strokeStyle = toHsl((h0 + h1) * 0.5);
        }
        targetCtx.stroke();
      }

      // Pass 3：弧线中心极细晶莹流光灯丝
      targetCtx.globalCompositeOperation = "source-over";
      const filamentStart = Math.floor(n * 0.3);
      if (n - filamentStart >= 2) {
        const ramp = filamentStart > 0 ? 8 : 0;
        fillRibbonBand(
          targetCtx,
          edgeAt(-0.28, filamentStart, ramp),
          edgeAt(0.28, filamentStart, ramp),
          whiteAlpha(isDark ? 0.68 : 0.55),
          filamentStart
        );
      }

      targetCtx.restore();
      return true;
    };

    const drawAll = (dt: number) => {
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const damp = Math.exp(-6.0 * dt);
      for (let s = strokes.length - 1; s >= 0; s -= 1) {
        const st = strokes[s];
        for (const pt of st.points) {
          pt.age += dt;
          pt.x += pt.vx * dt;
          pt.y += pt.vy * dt;
          pt.vx *= damp;
          pt.vy *= damp;
        }
        // 单调从尾部移除过期点，避免中间截断造成跳变
        while (st.points.length > 0 && st.points[0].age >= st.points[0].life) {
          st.points.shift();
        }
        if (st.points.length === 0) {
          strokes.splice(s, 1);
        }
      }

      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      if (isDark) {
        ctx.globalCompositeOperation = "screen";
      }

      for (const stroke of strokes) {
        if (drawStroke(scratchCtx, stroke)) {
          ctx.drawImage(scratchCanvas, 0, 0, width, height);
        }
      }

      ctx.restore();
    };

    const scheduleLoop = () => {
      if (rafId !== null || document.hidden) return;
      lastTickMs = performance.now();

      const tick = (now: number) => {
        rafId = null;
        if (document.hidden) return;

        const dt = Math.min((now - lastTickMs) / 1000, 0.05);
        lastTickMs = now;
        drawAll(dt);

        if (strokes.length > 0) {
          rafId = window.requestAnimationFrame(tick);
        }
      };

      rafId = window.requestAnimationFrame(tick);
    };

    const onPointerMove = (event: PointerEvent) => {
      const now = performance.now();
      const x = event.clientX;
      const y = event.clientY;
      const elapsed = now - lastMoveMs;
      const dtMove = Math.max(0.008, elapsed / 1000);

      const dx = lastRawX < -1000 ? 0 : x - lastRawX;
      const dy = lastRawY < -1000 ? 0 : y - lastRawY;
      const dist = lastRawX < -1000 ? 0 : Math.hypot(dx, dy);

      if (lastRawX >= -1000 && dist < MIN_POINT_DIST && elapsed < SPLIT_TIME_THRESHOLD_MS) {
        return;
      }

      const speed = dist / dtMove;
      const life = POINT_LIFE_SEC;
      const vx = clamp((dx / dtMove) * 0.022, -26, 26);
      const vy = clamp((dy / dtMove) * 0.022, -26, 26);

      const prevHue = hueCursor;
      const hueDelta = dist * 0.55 + Math.min(dtMove, 0.25) * 45;
      hueCursor = prevHue + hueDelta;

      const shouldSplit =
        strokes.length === 0 ||
        lastRawX < -1000 ||
        dist > SPLIT_DIST_THRESHOLD ||
        elapsed > SPLIT_TIME_THRESHOLD_MS;

      let activeStroke: TrailStroke;
      if (shouldSplit) {
        if (strokes.length >= MAX_STROKES) {
          strokes.shift();
        }
        strokeSeq += 1;
        activeStroke = { id: strokeSeq, points: [] };
        strokes.push(activeStroke);
      } else {
        activeStroke = strokes[strokes.length - 1];
      }

      if (!shouldSplit && dist > SUBDIVIDE_THRESHOLD) {
        const steps = Math.min(16, Math.ceil(dist / 10));
        for (let k = 1; k < steps; k += 1) {
          const t = k / steps;
          pushPointToStroke(activeStroke, {
            x: lastRawX + dx * t,
            y: lastRawY + dy * t,
            vx,
            vy,
            age: (1 - t) * 0.012,
            life,
            speed,
            hue: prevHue + hueDelta * t,
          });
        }
      }

      pushPointToStroke(activeStroke, {
        x,
        y,
        vx,
        vy,
        age: 0,
        life,
        speed,
        hue: hueCursor,
      });

      lastRawX = x;
      lastRawY = y;
      lastMoveMs = now;
      scheduleLoop();
    };

    const onPointerDown = (event: PointerEvent) => {
      lastRawX = event.clientX;
      lastRawY = event.clientY;
      lastMoveMs = performance.now();
      hueCursor += 18;
    };

    const onVisibilityChange = () => {
      if (document.hidden && rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      } else if (!document.hidden && strokes.length > 0) {
        scheduleLoop();
      }
    };

    const themeObserver = new MutationObserver(() => {
      isDark = readIsDark();
    });
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerdown", onPointerDown, { passive: true });
    window.addEventListener("resize", resize);
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      themeObserver.disconnect();
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, []);

  return <canvas ref={canvasRef} className="aurora-ripple-canvas" aria-hidden="true" />;
}
