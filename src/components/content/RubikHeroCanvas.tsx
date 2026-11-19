"use client";

/**
 * 首页三阶仿动画魔方交互舞台
 *
 * - 开场自动播放「不规则散落 → 聚合规整 → 逐层拧转复原 → 已复原」
 * - 动画结束后支持直接划动任意方块拧转各层、拖动空白或右键 360° 旋转视角
 * - 提供「打乱魔方」「撤销」与一键动画「恢复原样」按钮
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { RotateCcw, Shuffle, Sparkles, Undo2 } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import {
  RubikCubeEngine,
  type CubeStatusSnapshot,
} from "@/lib/rubik/cube-engine";

interface Props {
  variant?: "banner" | "portal";
}

const INITIAL_STATUS: CubeStatusSnapshot = {
  phase: "irregular",
  currentMoveLabel: "",
  stepIndex: 0,
  totalSteps: 8,
  userMoveCount: 0,
  isSolved: false,
  canInteract: false,
};

function readIsDark(): boolean {
  if (typeof document === "undefined") return false;
  return document.documentElement.getAttribute("data-theme") === "dark";
}

export default function RubikHeroCanvas({ variant = "portal" }: Props) {
  const { t } = useI18n();
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<RubikCubeEngine | null>(null);
  const isDarkRef = useRef(false);
  const sizeRef = useRef({ width: 0, height: 0, dpr: 1 });
  const rafRef = useRef<number | null>(null);
  const visibleRef = useRef(true);
  const loopEnabledRef = useRef(true);
  const lastStatusKeyRef = useRef("");

  const gestureRef = useRef<{
    mode: "none" | "slice" | "orbit";
    pointerId: number | null;
    lastX: number;
    lastY: number;
    lastTime: number;
  }>({
    mode: "none",
    pointerId: null,
    lastX: 0,
    lastY: 0,
    lastTime: 0,
  });

  const [isDragging, setIsDragging] = useState(false);
  const [isOverCube, setIsOverCube] = useState(false);
  const [status, setStatus] = useState<CubeStatusSnapshot>(INITIAL_STATUS);

  const syncStatusIfChanged = useCallback((engine: RubikCubeEngine) => {
    const next = engine.getStatus();
    const key = `${next.phase}:${next.stepIndex}:${next.currentMoveLabel}:${next.userMoveCount}:${next.isSolved}:${next.canInteract}`;
    if (key !== lastStatusKeyRef.current) {
      lastStatusKeyRef.current = key;
      setStatus(next);
    }
  }, []);

  const drawFrame = useCallback(() => {
    const canvas = canvasRef.current;
    const engine = engineRef.current;
    const { width, height, dpr } = sizeRef.current;
    if (!canvas || !engine || width <= 0 || height <= 0) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const isMobile = width < 768;
    const safeInsets =
      variant === "portal"
        ? { top: 8, bottom: 8 }
        : { top: isMobile ? 64 : 72, bottom: 48 };

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    engine.render(ctx, width, height, isDarkRef.current, safeInsets);
    ctx.restore();
  }, [variant]);

  const startLoop = useCallback(() => {
    if (rafRef.current !== null || !loopEnabledRef.current || !visibleRef.current) {
      return;
    }

    let lastTime = performance.now();

    const tick = (now: number) => {
      rafRef.current = null;
      if (!loopEnabledRef.current || !visibleRef.current || document.hidden) {
        return;
      }

      const engine = engineRef.current;
      if (!engine) return;

      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      engine.update(dt);
      syncStatusIfChanged(engine);
      drawFrame();

      rafRef.current = window.requestAnimationFrame(tick);
    };

    rafRef.current = window.requestAnimationFrame(tick);
  }, [drawFrame, syncStatusIfChanged]);

  const stopLoop = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const runAction = useCallback(
    (action: (engine: RubikCubeEngine) => void) => {
      const engine = engineRef.current;
      if (!engine) return;
      action(engine);
      loopEnabledRef.current = true;
      syncStatusIfChanged(engine);
      drawFrame();
      startLoop();
    },
    [drawFrame, startLoop, syncStatusIfChanged]
  );

  const handleReplayIntro = useCallback(
    () => runAction((engine) => engine.resetAndPlay()),
    [runAction]
  );

  const handleScramble = useCallback(
    () => runAction((engine) => engine.scrambleForPlay()),
    [runAction]
  );

  const handleUndo = useCallback(
    () => runAction((engine) => engine.undoLastMove()),
    [runAction]
  );

  const handleRestore = useCallback(
    () => runAction((engine) => engine.restoreToSolved()),
    [runAction]
  );

  useEffect(() => {
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    if (!stage || !canvas) return;

    const engine = new RubikCubeEngine();
    engineRef.current = engine;
    isDarkRef.current = readIsDark();

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reducedMotion) {
      engine.snapToSolved();
      loopEnabledRef.current = false;
    } else {
      engine.resetAndPlay();
      loopEnabledRef.current = true;
    }

    const updateCanvasSize = () => {
      const rect = canvas.getBoundingClientRect();
      const width = Math.max(1, Math.floor(rect.width));
      const height = Math.max(1, Math.floor(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      sizeRef.current = { width, height, dpr };
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      drawFrame();
    };

    updateCanvasSize();

    const resizeObserver = new ResizeObserver(() => {
      updateCanvasSize();
    });
    resizeObserver.observe(canvas);

    const themeObserver = new MutationObserver(() => {
      isDarkRef.current = readIsDark();
      drawFrame();
    });
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });

    const intersectionObserver = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        visibleRef.current = Boolean(entry?.isIntersecting);
        if (visibleRef.current && !document.hidden && loopEnabledRef.current) {
          startLoop();
        } else if (!visibleRef.current) {
          stopLoop();
        }
      },
      { threshold: 0.02 }
    );
    intersectionObserver.observe(stage);

    const onVisibilityChange = () => {
      if (document.hidden) {
        stopLoop();
      } else if (visibleRef.current && loopEnabledRef.current) {
        startLoop();
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    const initRaf = window.requestAnimationFrame(() => {
      syncStatusIfChanged(engine);
      drawFrame();
      if (loopEnabledRef.current && visibleRef.current && !document.hidden) {
        startLoop();
      }
    });

    return () => {
      window.cancelAnimationFrame(initRaf);
      stopLoop();
      resizeObserver.disconnect();
      themeObserver.disconnect();
      intersectionObserver.disconnect();
      document.removeEventListener("visibilitychange", onVisibilityChange);
      engineRef.current = null;
    };
  }, [drawFrame, startLoop, stopLoop, syncStatusIfChanged]);

  const toCanvasLocal = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    return {
      x: event.clientX - rect.left,
      y: event.clientY - rect.top,
    };
  };

  const onPointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const engine = engineRef.current;
    if (!engine) return;
    if (event.pointerType === "mouse" && event.button !== 0 && event.button !== 2) {
      return;
    }

    const local = toCanvasLocal(event);
    const now = performance.now();

    if (event.button !== 2 && engine.canInteract() && engine.beginSliceDrag(local.x, local.y)) {
      gestureRef.current = {
        mode: "slice",
        pointerId: event.pointerId,
        lastX: event.clientX,
        lastY: event.clientY,
        lastTime: now,
      };
      loopEnabledRef.current = true;
      startLoop();
    } else {
      gestureRef.current = {
        mode: "orbit",
        pointerId: event.pointerId,
        lastX: event.clientX,
        lastY: event.clientY,
        lastTime: now,
      };
      engine.setDragging(true);
    }

    setIsDragging(true);
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      /* ignore capture failure on synthetic pointers */
    }
  };

  const onPointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const engine = engineRef.current;
    if (!engine) return;
    const gesture = gestureRef.current;
    const local = toCanvasLocal(event);

    if (gesture.mode === "none") {
      if (event.pointerType === "mouse") {
        const changed = engine.setHoverPoint(local.x, local.y);
        setIsOverCube(engine.isHoveringCube());
        if (changed) drawFrame();
      }
      return;
    }

    if (gesture.pointerId !== event.pointerId) return;

    const now = performance.now();
    const dt = Math.max(0.008, (now - gesture.lastTime) / 1000);
    const dx = event.clientX - gesture.lastX;
    const dy = event.clientY - gesture.lastY;
    gesture.lastX = event.clientX;
    gesture.lastY = event.clientY;
    gesture.lastTime = now;

    if (gesture.mode === "slice") {
      engine.updateSliceDrag(local.x, local.y, dt);
      drawFrame();
    } else {
      engine.rotateView(dx, dy);
      drawFrame();
    }
  };

  const finishGesture = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const gesture = gestureRef.current;
    const engine = engineRef.current;
    if (gesture.mode === "none" || gesture.pointerId !== event.pointerId) return;

    const finishedMode = gesture.mode;
    gestureRef.current.mode = "none";
    gestureRef.current.pointerId = null;
    setIsDragging(false);

    if (event.pointerType !== "mouse") {
      setIsOverCube(false);
    }

    if (engine) {
      if (finishedMode === "slice") {
        engine.endSliceDrag();
        loopEnabledRef.current = true;
        syncStatusIfChanged(engine);
        startLoop();
        drawFrame();
      } else {
        engine.setDragging(false);
      }
    }

    try {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
    } catch {
      /* ignore */
    }
  };

  const onPointerLeave = () => {
    const engine = engineRef.current;
    if (!engine || gestureRef.current.mode !== "none") return;
    const changed = engine.setHoverPoint(null, null);
    setIsOverCube(false);
    if (changed) drawFrame();
  };

  const isIntroPhase =
    status.phase === "irregular" ||
    status.phase === "assembling" ||
    status.phase === "solving";

  const phaseLabel =
    status.phase === "irregular"
      ? t("rubik.statusIrregular")
      : status.phase === "assembling"
        ? t("rubik.statusAssembling")
        : status.phase === "solving"
          ? t("rubik.statusSolving")
          : status.phase === "scrambling"
            ? t("rubik.statusScrambling")
            : status.phase === "restoring"
              ? t("rubik.statusRestoring")
              : status.phase === "playing"
                ? t("rubik.statusPlaying").replace("{count}", String(status.userMoveCount))
                : t("rubik.statusSolved");

  const statusControls = (
    <div className={`rubik-hud${variant === "portal" ? " rubik-hud--portal" : ""}`}>
      <div className={`rubik-pill rubik-pill--${status.phase}`} aria-live="polite">
        <span className="rubik-pill__dot" aria-hidden="true" />
        <span className="rubik-pill__text">{phaseLabel}</span>
        {(status.phase === "solving" ||
          status.phase === "scrambling" ||
          status.phase === "restoring") &&
          status.currentMoveLabel && (
            <span className="rubik-pill__move">{status.currentMoveLabel}</span>
          )}
      </div>

      {isIntroPhase ? (
        <button
          type="button"
          onClick={handleReplayIntro}
          className="rubik-replay-btn"
          aria-label={t("rubik.replayIntro")}
        >
          <RotateCcw size={15} aria-hidden="true" />
          <span>{t("rubik.replayIntro")}</span>
        </button>
      ) : status.isSolved && status.phase === "solved" ? (
        <>
          <button
            type="button"
            onClick={handleScramble}
            className="rubik-action-btn"
            disabled={!status.canInteract}
          >
            <Shuffle size={15} aria-hidden="true" />
            <span>{t("rubik.scramble")}</span>
          </button>
          <button
            type="button"
            onClick={handleReplayIntro}
            className="rubik-replay-btn"
            aria-label={t("rubik.replayIntro")}
          >
            <RotateCcw size={15} aria-hidden="true" />
            <span>{t("rubik.replayIntro")}</span>
          </button>
        </>
      ) : (
        <>
          <button
            type="button"
            onClick={handleUndo}
            className="rubik-action-btn"
            disabled={status.userMoveCount === 0 || !status.canInteract}
          >
            <Undo2 size={15} aria-hidden="true" />
            <span>{t("rubik.undo")}</span>
          </button>
          <button
            type="button"
            onClick={handleScramble}
            className="rubik-action-btn"
            disabled={!status.canInteract}
          >
            <Shuffle size={15} aria-hidden="true" />
            <span>{t("rubik.scramble")}</span>
          </button>
          <button
            type="button"
            onClick={handleRestore}
            className="rubik-restore-btn"
            disabled={status.phase === "restoring" || status.phase === "scrambling"}
          >
            <Sparkles size={15} aria-hidden="true" />
            <span>{t("rubik.restore")}</span>
          </button>
        </>
      )}

      {variant === "banner" && <span className="rubik-hint">{t("rubik.playHint")}</span>}
    </div>
  );

  const canvasClassName = [
    "rubik-canvas",
    isDragging ? "is-dragging" : isOverCube ? "is-over-cube" : "",
  ]
    .filter(Boolean)
    .join(" ");

  if (variant === "portal") {
    return (
      <div className="rubik-stage rubik-stage--portal" ref={stageRef}>
        <div className="rubik-canvas-box">
          <canvas
            ref={canvasRef}
            className={canvasClassName}
            tabIndex={0}
            role="img"
            aria-label={t("rubik.ariaLabel")}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={finishGesture}
            onPointerCancel={finishGesture}
            onPointerLeave={onPointerLeave}
            onContextMenu={(e) => e.preventDefault()}
          />
        </div>
        {statusControls}
      </div>
    );
  }

  return (
    <div className="rubik-stage" ref={stageRef}>
      <canvas
        ref={canvasRef}
        className={canvasClassName}
        tabIndex={0}
        role="img"
        aria-label={t("rubik.ariaLabel")}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={finishGesture}
        onPointerCancel={finishGesture}
        onPointerLeave={onPointerLeave}
        onContextMenu={(e) => e.preventDefault()}
      />
      <div className="rubik-hud-wrap">{statusControls}</div>
    </div>
  );
}
