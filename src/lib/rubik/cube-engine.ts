/**
 * 三阶仿动画魔方 3D 渲染与状态机引擎（纯 TypeScript + Canvas 2D，零第三方依赖）
 *
 * 支持两条生命周期：
 * 1. 开场自动演练：
 *    irregular（错落不规则态）→ assembling（弹性聚合）→ solving（逐层拧转复原）→ solved
 * 2. 自由交互操控（开场结束后自动解锁）：
 *    - 直接在任意方块表面划动，实时随手势拧转对应 9 块层并弹性卡扣到位
 *    - 拖动空白处或右键拖拽 360° 旋转视角，撤销单步或随机打乱挑战
 *    - 随时点击「恢复原样」，根据当前操作历史化简后逐层动画复原（深层打乱则重演聚合复原）
 */

export type Axis = "x" | "y" | "z";
export type Layer = -1 | 0 | 1;
export type Dir = 1 | -1;
export type CubePhase =
  | "irregular"
  | "assembling"
  | "solving"
  | "solved"
  | "playing"
  | "scrambling"
  | "restoring";
export type FaceId = "U" | "D" | "F" | "B" | "R" | "L";

export interface Move {
  axis: Axis;
  layer: Layer;
  dir: Dir;
  label: string;
}

export interface CubeStatusSnapshot {
  phase: CubePhase;
  currentMoveLabel: string;
  stepIndex: number;
  totalSteps: number;
  userMoveCount: number;
  isSolved: boolean;
  canInteract: boolean;
}

interface Vec3 {
  x: number;
  y: number;
  z: number;
}

interface Vec2 {
  x: number;
  y: number;
}

/** 3×3 行优先矩阵 */
type Mat3 = [
  number, number, number,
  number, number, number,
  number, number, number,
];

interface CubieStickers {
  px: FaceId | null;
  nx: FaceId | null;
  py: FaceId | null;
  ny: FaceId | null;
  pz: FaceId | null;
  nz: FaceId | null;
}

interface Cubie {
  /** 复原态坐标（恒定） */
  solvedPos: Vec3;
  /** 当前离散网格坐标 {-1, 0, 1} */
  grid: Vec3;
  /** 当前离散正交旋转矩阵 */
  rot: Mat3;
  /** 不可变局部贴纸颜色 */
  stickers: CubieStickers;
  /** 不规则态位移向量 */
  scatterOffset: Vec3;
  /** 不规则态歪斜欧拉角 */
  scatterEuler: Vec3;
  /** 不规则态缩放 */
  scatterScale: number;
  /** 聚合错峰延迟 [0, 0.28] */
  staggerDelay: number;
  /** 呼吸悬浮相位 */
  floatPhase: number;
}

interface HitFace {
  key: string;
  points: [Vec2, Vec2, Vec2, Vec2];
  cubieGrid: Vec3;
  worldNormal: Vec3;
  faceCenterWorld: Vec3;
}

interface ActiveSliceDrag {
  hit: HitFace;
  startX: number;
  startY: number;
  locked: boolean;
  axis: Axis;
  layer: Layer;
  baseSign: Dir;
  screenDir: Vec2;
  angle: number;
  angularVel: number;
}

interface SnapAnim {
  axis: Axis;
  layer: Layer;
  fromAngle: number;
  toAngle: number;
  elapsed: number;
  duration: number;
  commitDir: Dir | 0;
}

interface ProjectedQuad {
  points: [Vec2, Vec2, Vec2, Vec2];
  center2D: Vec2;
  depthSq: number;
  normalView: Vec3;
  faceId: FaceId | null;
  chaos: number;
  hitKey: string;
}

interface Sparkle {
  x: number;
  y: number;
  size: number;
  phase: number;
  color: string;
}

const IDENTITY_MAT3: Mat3 = [1, 0, 0, 0, 1, 0, 0, 0, 1];

const FACE_PALETTE: Record<FaceId, { base: string; shade: string; glow: string }> = {
  U: { base: "#F8FAFC", shade: "#DCE6F2", glow: "#FFFFFF" }, // 珍珠白
  D: { base: "#FDE047", shade: "#EAB308", glow: "#FEF9C3" }, // 奶油柠黄
  F: { base: "#34D399", shade: "#059669", glow: "#A7F3D0" }, // 薄荷翡翠绿
  B: { base: "#60A5FA", shade: "#2563EB", glow: "#BFDBFE" }, // 晴空钴蓝
  R: { base: "#FB7185", shade: "#E11D48", glow: "#FECDD3" }, // 樱花绯粉
  L: { base: "#FB923C", shade: "#EA580C", glow: "#FED7AA" }, // 蜜桃橘
};

const LOCAL_FACES: ReadonlyArray<{
  key: keyof CubieStickers;
  normal: Vec3;
  corners: [Vec3, Vec3, Vec3, Vec3];
}> = [
  {
    key: "pz",
    normal: { x: 0, y: 0, z: 1 },
    corners: [
      { x: -1, y: 1, z: 1 },
      { x: 1, y: 1, z: 1 },
      { x: 1, y: -1, z: 1 },
      { x: -1, y: -1, z: 1 },
    ],
  },
  {
    key: "nz",
    normal: { x: 0, y: 0, z: -1 },
    corners: [
      { x: 1, y: 1, z: -1 },
      { x: -1, y: 1, z: -1 },
      { x: -1, y: -1, z: -1 },
      { x: 1, y: -1, z: -1 },
    ],
  },
  {
    key: "px",
    normal: { x: 1, y: 0, z: 0 },
    corners: [
      { x: 1, y: 1, z: 1 },
      { x: 1, y: 1, z: -1 },
      { x: 1, y: -1, z: -1 },
      { x: 1, y: -1, z: 1 },
    ],
  },
  {
    key: "nx",
    normal: { x: -1, y: 0, z: 0 },
    corners: [
      { x: -1, y: 1, z: -1 },
      { x: -1, y: 1, z: 1 },
      { x: -1, y: -1, z: 1 },
      { x: -1, y: -1, z: -1 },
    ],
  },
  {
    key: "py",
    normal: { x: 0, y: 1, z: 0 },
    corners: [
      { x: -1, y: 1, z: -1 },
      { x: 1, y: 1, z: -1 },
      { x: 1, y: 1, z: 1 },
      { x: -1, y: 1, z: 1 },
    ],
  },
  {
    key: "ny",
    normal: { x: 0, y: -1, z: 0 },
    corners: [
      { x: -1, y: -1, z: 1 },
      { x: 1, y: -1, z: 1 },
      { x: 1, y: -1, z: -1 },
      { x: -1, y: -1, z: -1 },
    ],
  },
];

const OUTER_FACE_CHECKS: ReadonlyArray<{
  axis: Axis;
  layer: Layer;
  normal: Vec3;
}> = [
  { axis: "x", layer: 1, normal: { x: 1, y: 0, z: 0 } },
  { axis: "x", layer: -1, normal: { x: -1, y: 0, z: 0 } },
  { axis: "y", layer: 1, normal: { x: 0, y: 1, z: 0 } },
  { axis: "y", layer: -1, normal: { x: 0, y: -1, z: 0 } },
  { axis: "z", layer: 1, normal: { x: 0, y: 0, z: 1 } },
  { axis: "z", layer: -1, normal: { x: 0, y: 0, z: -1 } },
];

const DEFAULT_PITCH = 0.45;
const DEFAULT_YAW = -0.62;
const CAM_DIST = 7.7;
const CUBIE_HALF = 0.47;
const STICKER_INSET = 0.115;

const IRREGULAR_HOLD_SEC = 0.32;
const ASSEMBLE_SEC = 0.86;
const INTRO_TURN_SEC = 0.31;
const SCRAMBLE_TURN_SEC = 0.15;
const SOLVED_FLASH_SEC = 1.05;
const SCRAMBLE_COUNT = 8;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpVec2(a: Vec2, b: Vec2, t: number): Vec2 {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

function easeOutBack(t: number, s = 1.45): number {
  const x = t - 1;
  return 1 + (s + 1) * x * x * x + s * x * x;
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - clamp(t, 0, 1), 3);
}

/** 拧层曲线：利落加速并在到位处带一丝机械卡扣回弹 */
function easeTurnSnap(t: number): number {
  const c = easeInOutCubic(clamp(t, 0, 1));
  const bump = Math.sin(clamp((t - 0.65) / 0.35, 0, 1) * Math.PI) * 0.032;
  return c + bump;
}

function mat3AxisRotation(axis: Axis, angle: number): Mat3 {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  if (axis === "x") {
    return [1, 0, 0, 0, c, -s, 0, s, c];
  }
  if (axis === "y") {
    return [c, 0, s, 0, 1, 0, -s, 0, c];
  }
  return [c, -s, 0, s, c, 0, 0, 0, 1];
}

function mulMat3(a: Mat3, b: Mat3): Mat3 {
  return [
    a[0] * b[0] + a[1] * b[3] + a[2] * b[6],
    a[0] * b[1] + a[1] * b[4] + a[2] * b[7],
    a[0] * b[2] + a[1] * b[5] + a[2] * b[8],
    a[3] * b[0] + a[4] * b[3] + a[5] * b[6],
    a[3] * b[1] + a[4] * b[4] + a[5] * b[7],
    a[3] * b[2] + a[4] * b[5] + a[5] * b[8],
    a[6] * b[0] + a[7] * b[3] + a[8] * b[6],
    a[6] * b[1] + a[7] * b[4] + a[8] * b[7],
    a[6] * b[2] + a[7] * b[5] + a[8] * b[8],
  ];
}

function transformVec3(m: Mat3, v: Vec3): Vec3 {
  return {
    x: m[0] * v.x + m[1] * v.y + m[2] * v.z,
    y: m[3] * v.x + m[4] * v.y + m[5] * v.z,
    z: m[6] * v.x + m[7] * v.y + m[8] * v.z,
  };
}

function roundVec3(v: Vec3): Vec3 {
  return {
    x: Math.round(v.x),
    y: Math.round(v.y),
    z: Math.round(v.z),
  };
}

function crossVec3(a: Vec3, b: Vec3): Vec3 {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

function roundMat3(m: Mat3): Mat3 {
  return [
    Math.round(m[0]), Math.round(m[1]), Math.round(m[2]),
    Math.round(m[3]), Math.round(m[4]), Math.round(m[5]),
    Math.round(m[6]), Math.round(m[7]), Math.round(m[8]),
  ];
}

function eulerToMat3(e: Vec3): Mat3 {
  return mulMat3(
    mat3AxisRotation("z", e.z),
    mulMat3(mat3AxisRotation("y", e.y), mat3AxisRotation("x", e.x))
  );
}

function moveNotation(axis: Axis, layer: Layer, dir: Dir): string {
  if (axis === "x") {
    if (layer === 1) return dir === -1 ? "R" : "R'";
    if (layer === -1) return dir === 1 ? "L" : "L'";
    return dir === 1 ? "M" : "M'";
  }
  if (axis === "y") {
    if (layer === 1) return dir === -1 ? "U" : "U'";
    if (layer === -1) return dir === 1 ? "D" : "D'";
    return dir === 1 ? "E" : "E'";
  }
  if (layer === 1) return dir === -1 ? "F" : "F'";
  if (layer === -1) return dir === 1 ? "B" : "B'";
  return dir === -1 ? "S" : "S'";
}

function invertMove(move: Move): Move {
  const dir: Dir = move.dir === 1 ? -1 : 1;
  return {
    axis: move.axis,
    layer: move.layer,
    dir,
    label: moveNotation(move.axis, move.layer, dir),
  };
}

function buildScramble(count: number): Move[] {
  const axes: Axis[] = ["x", "y", "z"];
  const outerLayers: Layer[] = [-1, 1];
  const dirs: Dir[] = [-1, 1];
  const moves: Move[] = [];
  let prevAxis: Axis | null = null;

  for (let i = 0; i < count; i += 1) {
    const candidates = axes.filter((a) => a !== prevAxis);
    const axis = candidates[Math.floor(Math.random() * candidates.length)];
    const layer =
      i % 3 === 0
        ? 1
        : outerLayers[Math.floor(Math.random() * outerLayers.length)];
    const dir = dirs[Math.floor(Math.random() * dirs.length)];
    moves.push({
      axis,
      layer,
      dir,
      label: moveNotation(axis, layer, dir),
    });
    prevAxis = axis;
  }
  return moves;
}

/** 合并同轴相邻旋转并约去自相抵消的操作 */
function simplifyMoveHistory(history: Move[]): Move[] {
  let current = [...history];
  let changed = true;

  while (changed && current.length > 0) {
    changed = false;
    const next: Move[] = [];
    let i = 0;

    while (i < current.length) {
      const axis = current[i].axis;
      const sums: Record<Layer, number> = { "-1": 0, "0": 0, "1": 0 };
      let runLen = 0;

      while (i < current.length && current[i].axis === axis) {
        sums[current[i].layer] += current[i].dir;
        runLen += 1;
        i += 1;
      }

      const layers: Layer[] = [-1, 0, 1];
      let emitted = 0;
      for (const layer of layers) {
        const mod = ((sums[layer] % 4) + 4) % 4;
        if (mod === 1) {
          next.push({ axis, layer, dir: 1, label: moveNotation(axis, layer, 1) });
          emitted += 1;
        } else if (mod === 2) {
          const m = { axis, layer, dir: 1 as Dir, label: moveNotation(axis, layer, 1) };
          next.push(m, { ...m });
          emitted += 2;
        } else if (mod === 3) {
          next.push({ axis, layer, dir: -1, label: moveNotation(axis, layer, -1) });
          emitted += 1;
        }
      }

      if (emitted < runLen) {
        changed = true;
      }
    }

    current = next;
  }

  return current;
}

function isPointInQuad(
  px: number,
  py: number,
  pts: readonly [Vec2, Vec2, Vec2, Vec2]
): boolean {
  let pos = 0;
  let neg = 0;
  for (let i = 0; i < 4; i += 1) {
    const a = pts[i];
    const b = pts[(i + 1) % 4];
    const cross = (b.x - a.x) * (py - a.y) - (b.y - a.y) * (px - a.x);
    if (cross > 0) pos += 1;
    else if (cross < 0) neg += 1;
    if (pos > 0 && neg > 0) return false;
  }
  return pos > 0 || neg > 0;
}

function tangentPairForNormal(n: Vec3): [Vec3, Vec3] {
  if (Math.abs(n.x) === 1) {
    return [
      { x: 0, y: 1, z: 0 },
      { x: 0, y: 0, z: 1 },
    ];
  }
  if (Math.abs(n.y) === 1) {
    return [
      { x: 1, y: 0, z: 0 },
      { x: 0, y: 0, z: 1 },
    ];
  }
  return [
    { x: 1, y: 0, z: 0 },
    { x: 0, y: 1, z: 0 },
  ];
}

function dominantAxisOf(v: Vec3): Axis {
  const ax = Math.abs(v.x);
  const ay = Math.abs(v.y);
  const az = Math.abs(v.z);
  if (ax >= ay && ax >= az) return "x";
  if (ay >= az) return "y";
  return "z";
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  const num = Number.parseInt(clean, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function mixHex(a: string, b: string, t: number): string {
  const [r1, g1, b1] = hexToRgb(a);
  const [r2, g2, b2] = hexToRgb(b);
  const k = clamp(t, 0, 1);
  const r = Math.round(r1 + (r2 - r1) * k);
  const g = Math.round(g1 + (g2 - g1) * k);
  const bl = Math.round(b1 + (b2 - b1) * k);
  return `rgb(${r}, ${g}, ${bl})`;
}

/** 沿投影四边形做透视一致的圆角路径 */
function traceRoundedQuad(
  ctx: CanvasRenderingContext2D,
  pts: readonly [Vec2, Vec2, Vec2, Vec2],
  cornerRatio: number
) {
  const n = 4;
  ctx.beginPath();
  for (let i = 0; i < n; i += 1) {
    const prev = pts[(i + n - 1) % n];
    const curr = pts[i];
    const next = pts[(i + 1) % n];
    const enter = lerpVec2(curr, prev, cornerRatio);
    const leave = lerpVec2(curr, next, cornerRatio);
    if (i === 0) {
      ctx.moveTo(enter.x, enter.y);
    } else {
      ctx.lineTo(enter.x, enter.y);
    }
    ctx.quadraticCurveTo(curr.x, curr.y, leave.x, leave.y);
  }
  ctx.closePath();
}

function bilerpQuad(
  pts: readonly [Vec2, Vec2, Vec2, Vec2],
  u: number,
  v: number
): Vec2 {
  const top = lerpVec2(pts[0], pts[1], u);
  const bottom = lerpVec2(pts[3], pts[2], u);
  return lerpVec2(top, bottom, v);
}

function insetQuad(
  pts: readonly [Vec2, Vec2, Vec2, Vec2],
  inset: number
): [Vec2, Vec2, Vec2, Vec2] {
  const hi = 1 - inset;
  return [
    bilerpQuad(pts, inset, inset),
    bilerpQuad(pts, hi, inset),
    bilerpQuad(pts, hi, hi),
    bilerpQuad(pts, inset, hi),
  ];
}

function drawFourPointStar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  alpha: number,
  color: string
) {
  if (alpha <= 0.01 || radius <= 0.5) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  const inner = radius * 0.24;
  for (let i = 0; i < 8; i += 1) {
    const r = i % 2 === 0 ? radius : inner;
    const angle = (i * Math.PI) / 4;
    const px = Math.cos(angle) * r;
    const py = Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export class RubikCubeEngine {
  private cubies: Cubie[] = [];
  private solveQueue: Move[] = [];
  private stepIndex = 0;
  private stepElapsed = 0;
  private turnDuration = INTRO_TURN_SEC;

  private phase: CubePhase = "irregular";
  private phaseElapsed = 0;
  private solvedFlash = 0;
  private idleTime = 0;

  private pitch = DEFAULT_PITCH;
  private yaw = DEFAULT_YAW;
  private velPitch = 0;
  private velYaw = 0;
  private isDragging = false;
  private userControlled = false;

  private userMoveHistory: Move[] = [];
  private returnToPlayAfterQueue = false;
  private recordQueueToHistory = false;

  private activeSliceDrag: ActiveSliceDrag | null = null;
  private snapAnim: SnapAnim | null = null;
  private hitFaces: HitFace[] = [];
  private hoveredKey: string | null = null;

  private lastViewMat: Mat3 = [...IDENTITY_MAT3];
  private lastCx = 0;
  private lastCy = 0;
  private lastFocal = 300;
  private lastMinDim = 300;
  private lastFloatY = 0;

  private sparkles: Sparkle[] = [];

  constructor() {
    this.resetAndPlay();
  }

  private initSolvedCubies(): Cubie[] {
    const list: Cubie[] = [];
    for (let gx = -1; gx <= 1; gx += 1) {
      for (let gy = -1; gy <= 1; gy += 1) {
        for (let gz = -1; gz <= 1; gz += 1) {
          const r = Math.hypot(gx, gy, gz) || 0.35;
          const radialPush = 0.52 + Math.random() * 0.72;
          const nx = gx / r + (Math.random() - 0.5) * 0.65;
          const ny = gy / r + (Math.random() - 0.5) * 0.62 + 0.1;
          const nz = gz / r + (Math.random() - 0.5) * 0.65;
          list.push({
            solvedPos: { x: gx, y: gy, z: gz },
            grid: { x: gx, y: gy, z: gz },
            rot: [...IDENTITY_MAT3],
            stickers: {
              px: gx === 1 ? "R" : null,
              nx: gx === -1 ? "L" : null,
              py: gy === 1 ? "U" : null,
              ny: gy === -1 ? "D" : null,
              pz: gz === 1 ? "F" : null,
              nz: gz === -1 ? "B" : null,
            },
            scatterOffset: {
              x: nx * radialPush,
              y: ny * radialPush,
              z: nz * radialPush,
            },
            scatterEuler: {
              x: (Math.random() - 0.5) * 1.9,
              y: (Math.random() - 0.5) * 2.1,
              z: (Math.random() - 0.5) * 1.9,
            },
            scatterScale: 0.72 + Math.random() * 0.38,
            staggerDelay: clamp((r / 1.75) * 0.22 + Math.random() * 0.08, 0, 0.28),
            floatPhase: Math.random() * Math.PI * 2,
          });
        }
      }
    }
    return list;
  }

  private applyDiscreteMove(move: Move) {
    const rot90 = roundMat3(mat3AxisRotation(move.axis, move.dir * (Math.PI / 2)));
    for (const cubie of this.cubies) {
      if (cubie.grid[move.axis] !== move.layer) continue;
      const rotatedPos = transformVec3(rot90, cubie.grid);
      cubie.grid = {
        x: Math.round(rotatedPos.x),
        y: Math.round(rotatedPos.y),
        z: Math.round(rotatedPos.z),
      };
      cubie.rot = roundMat3(mulMat3(rot90, cubie.rot));
    }
  }

  private seedSparkles() {
    const colors = ["#34D399", "#F472B6", "#FFFFFF", "#FDE047"];
    this.sparkles = Array.from({ length: 8 }, (_, idx) => {
      const angle = (idx / 8) * Math.PI * 2 + Math.random() * 0.45;
      const dist = 0.85 + Math.random() * 0.35;
      return {
        x: Math.cos(angle) * dist,
        y: Math.sin(angle) * dist,
        size: 6 + Math.random() * 7,
        phase: Math.random() * 0.35,
        color: colors[idx % colors.length],
      };
    });
  }

  /** 检查六个外表面的九宫格颜色是否全部各自统一 */
  public isCubeSolved(): boolean {
    if (this.cubies.length !== 27) return false;

    for (const check of OUTER_FACE_CHECKS) {
      let expected: FaceId | null = null;
      for (const cubie of this.cubies) {
        if (cubie.grid[check.axis] !== check.layer) continue;
        let matched: FaceId | null = null;
        for (const lf of LOCAL_FACES) {
          const wn = roundVec3(transformVec3(cubie.rot, lf.normal));
          if (
            wn.x === check.normal.x &&
            wn.y === check.normal.y &&
            wn.z === check.normal.z
          ) {
            matched = cubie.stickers[lf.key];
            break;
          }
        }
        if (!matched) return false;
        if (expected === null) expected = matched;
        else if (matched !== expected) return false;
      }
    }
    return true;
  }

  public canInteract(): boolean {
    return (
      (this.phase === "solved" || this.phase === "playing") &&
      this.snapAnim === null
    );
  }

  private checkManualSolve() {
    if (this.isCubeSolved()) {
      this.userMoveHistory = [];
      this.phase = "solved";
      this.phaseElapsed = 0;
      this.solvedFlash = 1;
      this.seedSparkles();
    } else {
      this.phase = "playing";
    }
  }

  /** 重新生成不规则散落 + 合法打乱，并立即从头播放复原动画 */
  public resetAndPlay() {
    this.cubies = this.initSolvedCubies();
    const scramble = buildScramble(SCRAMBLE_COUNT);
    for (const move of scramble) {
      this.applyDiscreteMove(move);
    }
    this.solveQueue = scramble.slice().reverse().map(invertMove);
    this.stepIndex = 0;
    this.stepElapsed = 0;
    this.turnDuration = INTRO_TURN_SEC;
    this.phase = "irregular";
    this.phaseElapsed = 0;
    this.solvedFlash = 0;
    this.idleTime = 0;
    this.pitch = DEFAULT_PITCH;
    this.yaw = DEFAULT_YAW;
    this.velPitch = 0;
    this.velYaw = 0;
    this.userControlled = false;
    this.userMoveHistory = [];
    this.returnToPlayAfterQueue = false;
    this.recordQueueToHistory = false;
    this.activeSliceDrag = null;
    this.snapAnim = null;
    this.hoveredKey = null;
    this.seedSparkles();
  }

  /** 无动画模式：直接呈现规整已复原的三阶魔方 */
  public snapToSolved() {
    this.cubies = this.initSolvedCubies();
    this.solveQueue = [];
    this.stepIndex = SCRAMBLE_COUNT;
    this.stepElapsed = 0;
    this.phase = "solved";
    this.phaseElapsed = SOLVED_FLASH_SEC;
    this.solvedFlash = 0;
    this.idleTime = 0;
    this.pitch = DEFAULT_PITCH;
    this.yaw = DEFAULT_YAW;
    this.velPitch = 0;
    this.velYaw = 0;
    this.userControlled = false;
    this.userMoveHistory = [];
    this.returnToPlayAfterQueue = false;
    this.recordQueueToHistory = false;
    this.activeSliceDrag = null;
    this.snapAnim = null;
    this.hoveredKey = null;
  }

  /** 打乱魔方供用户自己尝试复原 */
  public scrambleForPlay() {
    if (!this.canInteract()) return;
    this.userControlled = true;
    this.activeSliceDrag = null;
    this.hoveredKey = null;
    this.solvedFlash = 0;
    this.solveQueue = buildScramble(SCRAMBLE_COUNT);
    this.stepIndex = 0;
    this.stepElapsed = 0;
    this.turnDuration = SCRAMBLE_TURN_SEC;
    this.phase = "scrambling";
    this.phaseElapsed = 0;
    this.returnToPlayAfterQueue = true;
    this.recordQueueToHistory = true;
  }

  /** 撤销用户上一步操作 */
  public undoLastMove() {
    if (!this.canInteract() || this.userMoveHistory.length === 0) return;
    const last = this.userMoveHistory.pop();
    if (!last) return;
    this.userControlled = true;
    this.activeSliceDrag = null;
    this.hoveredKey = null;
    this.solveQueue = [invertMove(last)];
    this.stepIndex = 0;
    this.stepElapsed = 0;
    this.turnDuration = 0.18;
    this.phase = "restoring";
    this.phaseElapsed = 0;
    this.returnToPlayAfterQueue = true;
    this.recordQueueToHistory = false;
  }

  /** 拼不出来时一键逐层恢复原样 */
  public restoreToSolved() {
    if (
      this.phase === "irregular" ||
      this.phase === "assembling" ||
      this.phase === "solving" ||
      this.phase === "restoring"
    ) {
      return;
    }

    if (this.isCubeSolved()) {
      this.userMoveHistory = [];
      this.phase = "solved";
      this.solvedFlash = 1;
      this.seedSparkles();
      return;
    }

    this.activeSliceDrag = null;
    this.snapAnim = null;
    this.hoveredKey = null;

    const simplified = simplifyMoveHistory(this.userMoveHistory);
    if (simplified.length === 0) {
      this.resetAndPlay();
      return;
    }

    if (simplified.length > 24) {
      // 深层打乱超过 24 步时，用标志性聚合并快速复原确保流畅且必成
      this.resetAndPlay();
      return;
    }

    this.solveQueue = simplified.slice().reverse().map(invertMove);
    this.stepIndex = 0;
    this.stepElapsed = 0;
    this.turnDuration = clamp(2.6 / this.solveQueue.length, 0.12, 0.26);
    this.phase = "restoring";
    this.phaseElapsed = 0;
    this.returnToPlayAfterQueue = false;
    this.recordQueueToHistory = false;
  }

  public setDragging(dragging: boolean) {
    this.isDragging = dragging;
    if (dragging) {
      this.userControlled = true;
    }
  }

  public rotateView(deltaX: number, deltaY: number) {
    this.userControlled = true;
    const sensitivity = 0.0082;
    this.yaw += deltaX * sensitivity;
    this.pitch = clamp(this.pitch + deltaY * sensitivity, -1.18, 1.18);
    this.velYaw = deltaX * sensitivity * 12;
    this.velPitch = deltaY * sensitivity * 12;
  }

  private projectWorldPoint(wp: Vec3): Vec2 {
    const vp = transformVec3(this.lastViewMat, {
      x: wp.x,
      y: wp.y + this.lastFloatY,
      z: wp.z,
    });
    const zDepth = Math.max(0.8, CAM_DIST - vp.z);
    const sc = this.lastFocal / zDepth;
    return {
      x: this.lastCx + vp.x * sc,
      y: this.lastCy - vp.y * sc,
    };
  }

  public hitTest(x: number, y: number): HitFace | null {
    for (let i = this.hitFaces.length - 1; i >= 0; i -= 1) {
      const face = this.hitFaces[i];
      if (isPointInQuad(x, y, face.points)) {
        return face;
      }
    }
    return null;
  }

  /** 鼠标悬停检测，返回是否需要重绘 */
  public setHoverPoint(x: number | null, y: number | null): boolean {
    if (!this.canInteract() || x === null || y === null) {
      if (this.hoveredKey !== null) {
        this.hoveredKey = null;
        return true;
      }
      return false;
    }
    const hit = this.hitTest(x, y);
    const nextKey = hit ? hit.key : null;
    if (nextKey !== this.hoveredKey) {
      this.hoveredKey = nextKey;
      return true;
    }
    return false;
  }

  public isHoveringCube(): boolean {
    return this.hoveredKey !== null;
  }

  /** 尝试在方块表面开始划动拧层；命中方块返回 true，空白处返回 false */
  public beginSliceDrag(x: number, y: number): boolean {
    if (!this.canInteract()) return false;
    const hit = this.hitTest(x, y);
    if (!hit) return false;

    this.userControlled = true;
    this.solvedFlash = 0;
    this.hoveredKey = hit.key;
    this.activeSliceDrag = {
      hit,
      startX: x,
      startY: y,
      locked: false,
      axis: "y",
      layer: 0,
      baseSign: 1,
      screenDir: { x: 1, y: 0 },
      angle: 0,
      angularVel: 0,
    };
    return true;
  }

  public updateSliceDrag(x: number, y: number, dtSeconds: number) {
    const drag = this.activeSliceDrag;
    if (!drag) return;

    if (!drag.locked) {
      const dx = x - drag.startX;
      const dy = y - drag.startY;
      if (Math.hypot(dx, dy) < 7) return;

      const [t1, t2] = tangentPairForNormal(drag.hit.worldNormal);
      const origin = this.projectWorldPoint(drag.hit.faceCenterWorld);

      const p1 = this.projectWorldPoint({
        x: drag.hit.faceCenterWorld.x + t1.x * 0.55,
        y: drag.hit.faceCenterWorld.y + t1.y * 0.55,
        z: drag.hit.faceCenterWorld.z + t1.z * 0.55,
      });
      const p2 = this.projectWorldPoint({
        x: drag.hit.faceCenterWorld.x + t2.x * 0.55,
        y: drag.hit.faceCenterWorld.y + t2.y * 0.55,
        z: drag.hit.faceCenterWorld.z + t2.z * 0.55,
      });

      const s1Raw = { x: p1.x - origin.x, y: p1.y - origin.y };
      const s2Raw = { x: p2.x - origin.x, y: p2.y - origin.y };
      const len1 = Math.hypot(s1Raw.x, s1Raw.y) || 1;
      const len2 = Math.hypot(s2Raw.x, s2Raw.y) || 1;
      const u1 = { x: s1Raw.x / len1, y: s1Raw.y / len1 };
      const u2 = { x: s2Raw.x / len2, y: s2Raw.y / len2 };

      const dot1 = dx * u1.x + dy * u1.y;
      const dot2 = dx * u2.x + dy * u2.y;

      let chosenTangent: Vec3;
      let screenDir: Vec2;
      if (Math.abs(dot1) >= Math.abs(dot2)) {
        const sign = dot1 >= 0 ? 1 : -1;
        chosenTangent = { x: t1.x * sign, y: t1.y * sign, z: t1.z * sign };
        screenDir = { x: u1.x * sign, y: u1.y * sign };
      } else {
        const sign = dot2 >= 0 ? 1 : -1;
        chosenTangent = { x: t2.x * sign, y: t2.y * sign, z: t2.z * sign };
        screenDir = { x: u2.x * sign, y: u2.y * sign };
      }

      const rotVec = crossVec3(drag.hit.worldNormal, chosenTangent);
      const axis = dominantAxisOf(rotVec);
      const baseSign: Dir = rotVec[axis] >= 0 ? 1 : -1;
      const layer = Math.round(drag.hit.cubieGrid[axis]) as Layer;

      drag.axis = axis;
      drag.layer = layer;
      drag.baseSign = baseSign;
      drag.screenDir = screenDir;
      drag.locked = true;
    }

    const projPx =
      (x - drag.startX) * drag.screenDir.x + (y - drag.startY) * drag.screenDir.y;
    const pxPer90Deg = Math.max(52, this.lastMinDim * 0.22);
    const nextAngle = clamp(
      (projPx / pxPer90Deg) * (Math.PI / 2) * drag.baseSign,
      -Math.PI * 0.56,
      Math.PI * 0.56
    );
    const dt = Math.max(0.008, dtSeconds);
    drag.angularVel = (nextAngle - drag.angle) / dt;
    drag.angle = nextAngle;
  }

  public endSliceDrag() {
    const drag = this.activeSliceDrag;
    this.activeSliceDrag = null;
    if (!drag || !drag.locked) return;

    const absA = Math.abs(drag.angle);
    const shouldCommit =
      absA >= 0.24 || (Math.abs(drag.angularVel) > 2.2 && absA > 0.06);

    if (shouldCommit) {
      const dir: Dir = drag.angle >= 0 ? 1 : -1;
      this.snapAnim = {
        axis: drag.axis,
        layer: drag.layer,
        fromAngle: drag.angle,
        toAngle: dir * (Math.PI / 2),
        elapsed: 0,
        duration: 0.13,
        commitDir: dir,
      };
    } else {
      this.snapAnim = {
        axis: drag.axis,
        layer: drag.layer,
        fromAngle: drag.angle,
        toAngle: 0,
        elapsed: 0,
        duration: 0.14,
        commitDir: 0,
      };
    }
  }

  public getStatus(): CubeStatusSnapshot {
    const isQueuePhase =
      this.phase === "solving" ||
      this.phase === "scrambling" ||
      this.phase === "restoring";
    const activeMove =
      isQueuePhase && this.stepIndex < this.solveQueue.length
        ? this.solveQueue[this.stepIndex].label
        : "";
    return {
      phase: this.phase,
      currentMoveLabel: activeMove,
      stepIndex: this.stepIndex,
      totalSteps: this.solveQueue.length || SCRAMBLE_COUNT,
      userMoveCount: this.userMoveHistory.length,
      isSolved: this.isCubeSolved(),
      canInteract: this.canInteract(),
    };
  }

  public update(dtSeconds: number) {
    const dt = clamp(dtSeconds, 0, 0.05);
    this.idleTime += dt;
    this.phaseElapsed += dt;

    // 拖拽惯性衰减；用户接管操控后取消自动公转以便稳定拼拧
    if (!this.isDragging && !this.activeSliceDrag) {
      this.yaw += this.velYaw * dt;
      this.pitch = clamp(this.pitch + this.velPitch * dt, -1.18, 1.18);
      const decay = Math.exp(-5.8 * dt);
      this.velYaw *= decay;
      this.velPitch *= decay;

      if (!this.userControlled) {
        if (this.phase === "irregular" || this.phase === "assembling") {
          this.yaw += 0.24 * dt;
        } else if (this.phase === "solving") {
          this.yaw += 0.14 * dt;
        } else if (this.phase === "solved") {
          this.yaw += 0.32 * dt;
        }
      }
    }

    if (this.snapAnim) {
      this.snapAnim.elapsed += dt;
      if (this.snapAnim.elapsed >= this.snapAnim.duration) {
        const finished = this.snapAnim;
        this.snapAnim = null;
        if (finished.commitDir !== 0) {
          const move: Move = {
            axis: finished.axis,
            layer: finished.layer,
            dir: finished.commitDir,
            label: moveNotation(finished.axis, finished.layer, finished.commitDir),
          };
          this.applyDiscreteMove(move);
          this.userMoveHistory.push(move);
          this.checkManualSolve();
        }
      }
      return;
    }

    if (this.phase === "irregular") {
      if (this.phaseElapsed >= IRREGULAR_HOLD_SEC) {
        this.phase = "assembling";
        this.phaseElapsed = 0;
      }
      return;
    }

    if (this.phase === "assembling") {
      if (this.phaseElapsed >= ASSEMBLE_SEC) {
        this.phase = "solving";
        this.phaseElapsed = 0;
        this.stepIndex = 0;
        this.stepElapsed = 0;
        this.turnDuration = INTRO_TURN_SEC;
      }
      return;
    }

    if (
      this.phase === "solving" ||
      this.phase === "scrambling" ||
      this.phase === "restoring"
    ) {
      this.stepElapsed += dt;
      while (
        this.stepElapsed >= this.turnDuration &&
        this.stepIndex < this.solveQueue.length
      ) {
        const committed = this.solveQueue[this.stepIndex];
        this.applyDiscreteMove(committed);
        if (this.recordQueueToHistory) {
          this.userMoveHistory.push(committed);
        }
        this.stepIndex += 1;
        this.stepElapsed -= this.turnDuration;
      }

      if (this.stepIndex >= this.solveQueue.length) {
        const wasReturnToPlay = this.returnToPlayAfterQueue;
        this.returnToPlayAfterQueue = false;
        this.recordQueueToHistory = false;
        this.solveQueue = [];

        if (wasReturnToPlay) {
          this.checkManualSolve();
        } else {
          this.userMoveHistory = [];
          this.phase = "solved";
          this.phaseElapsed = 0;
          this.solvedFlash = 1;
          this.seedSparkles();
        }
      }
      return;
    }

    if (this.solvedFlash > 0) {
      this.solvedFlash = Math.max(0, this.solvedFlash - dt / SOLVED_FLASH_SEC);
    }
  }

  private getCubieChaos(cubie: Cubie): number {
    if (this.phase === "irregular") return 1;
    if (this.phase === "assembling") {
      const span = 1 - cubie.staggerDelay;
      const localT = clamp(
        (this.phaseElapsed / ASSEMBLE_SEC - cubie.staggerDelay) / span,
        0,
        1
      );
      return 1 - easeOutBack(localT, 1.38);
    }
    return 0;
  }

  public render(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    isDark: boolean,
    safeInsets: { top?: number; bottom?: number } = {}
  ) {
    ctx.clearRect(0, 0, width, height);
    this.hitFaces = [];
    if (width < 10 || height < 10) return;

    const topInset = safeInsets.top ?? 0;
    const bottomInset = safeInsets.bottom ?? 0;
    const safeHeight = Math.max(120, height - topInset - bottomInset);
    const minDim = Math.min(width, safeHeight);
    const focal = minDim * 1.12;
    const cx = width * 0.5;
    const cy = topInset + safeHeight * 0.5;

    const solvePop =
      this.phase === "solved" && this.solvedFlash > 0
        ? 1 + Math.sin((1 - this.solvedFlash) * Math.PI) * 0.048
        : 1;
    const floatY = Math.sin(this.idleTime * 1.7) * 0.075;

    const viewMat = mulMat3(
      mat3AxisRotation("x", this.pitch),
      mat3AxisRotation("y", this.yaw)
    );

    this.lastViewMat = viewMat;
    this.lastCx = cx;
    this.lastCy = cy;
    this.lastFocal = focal;
    this.lastMinDim = minDim;
    this.lastFloatY = floatY;

    // 统一解析当前旋转层：卡扣回弹 / 手指实时拖拽 / 队列自动拧转
    let activeSlice: {
      axis: Axis;
      layer: Layer;
      angle: number;
      progress: number;
      dir: Dir;
      showSpeedArc: boolean;
    } | null = null;

    if (this.snapAnim) {
      const p = clamp(this.snapAnim.elapsed / this.snapAnim.duration, 0, 1);
      const angle = lerp(
        this.snapAnim.fromAngle,
        this.snapAnim.toAngle,
        easeOutCubic(p)
      );
      activeSlice = {
        axis: this.snapAnim.axis,
        layer: this.snapAnim.layer,
        angle,
        progress: p,
        dir: angle >= 0 ? 1 : -1,
        showSpeedArc: false,
      };
    } else if (this.activeSliceDrag?.locked) {
      activeSlice = {
        axis: this.activeSliceDrag.axis,
        layer: this.activeSliceDrag.layer,
        angle: this.activeSliceDrag.angle,
        progress: Math.abs(this.activeSliceDrag.angle) / (Math.PI / 2),
        dir: this.activeSliceDrag.angle >= 0 ? 1 : -1,
        showSpeedArc: false,
      };
    } else if (
      (this.phase === "solving" ||
        this.phase === "scrambling" ||
        this.phase === "restoring") &&
      this.stepIndex < this.solveQueue.length
    ) {
      const move = this.solveQueue[this.stepIndex];
      const p = clamp(this.stepElapsed / this.turnDuration, 0, 1);
      activeSlice = {
        axis: move.axis,
        layer: move.layer,
        angle: easeTurnSnap(p) * move.dir * (Math.PI / 2),
        progress: p,
        dir: move.dir,
        showSpeedArc: true,
      };
    }

    const activeTurnMat = activeSlice
      ? mat3AxisRotation(activeSlice.axis, activeSlice.angle)
      : IDENTITY_MAT3;

    const avgChaos =
      this.phase === "irregular"
        ? 1
        : this.phase === "assembling"
          ? clamp(1 - this.phaseElapsed / ASSEMBLE_SEC, 0, 1)
          : 0;
    this.drawFloorShadow(ctx, cx, cy, minDim, floatY, avgChaos, isDark);

    const prepared = this.cubies.map((cubie) => {
      const chaos = this.getCubieChaos(cubie);
      const isTurning = Boolean(
        activeSlice && cubie.grid[activeSlice.axis] === activeSlice.layer
      );

      let pos: Vec3 = { x: cubie.grid.x, y: cubie.grid.y, z: cubie.grid.z };
      let rot = cubie.rot;

      if (chaos !== 0) {
        const floatAmp = clamp(chaos, 0, 1.2);
        const driftX =
          Math.sin(this.idleTime * 2.1 + cubie.floatPhase) * 0.06 * floatAmp;
        const driftY =
          Math.cos(this.idleTime * 1.8 + cubie.floatPhase * 1.3) * 0.07 * floatAmp;
        const driftZ =
          Math.sin(this.idleTime * 1.6 + cubie.floatPhase * 0.7) * 0.05 * floatAmp;
        pos = {
          x: pos.x + cubie.scatterOffset.x * chaos + driftX,
          y: pos.y + cubie.scatterOffset.y * chaos + driftY,
          z: pos.z + cubie.scatterOffset.z * chaos + driftZ,
        };
        rot = mulMat3(
          eulerToMat3({
            x: cubie.scatterEuler.x * chaos,
            y: cubie.scatterEuler.y * chaos,
            z: cubie.scatterEuler.z * chaos,
          }),
          rot
        );
      } else if (isTurning) {
        pos = transformVec3(activeTurnMat, pos);
        rot = mulMat3(activeTurnMat, rot);
      }

      pos = {
        x: pos.x * solvePop,
        y: (pos.y + floatY) * solvePop,
        z: pos.z * solvePop,
      };

      const viewPos = transformVec3(viewMat, pos);
      const dz = CAM_DIST - viewPos.z;
      const distSq = viewPos.x * viewPos.x + viewPos.y * viewPos.y + dz * dz;
      const scale = lerp(1, cubie.scatterScale, clamp(chaos, 0, 1)) * solvePop;

      return {
        cubie,
        pos,
        rot,
        chaos,
        distSq,
        scale,
        layerCoord: activeSlice ? cubie.grid[activeSlice.axis] : 0,
      };
    });

    if (activeSlice) {
      const axisVec: Vec3 =
        activeSlice.axis === "x"
          ? { x: 1, y: 0, z: 0 }
          : activeSlice.axis === "y"
            ? { x: 0, y: 1, z: 0 }
            : { x: 0, y: 0, z: 1 };
      const axisViewZ = transformVec3(viewMat, axisVec).z;

      prepared.sort((a, b) => {
        if (a.layerCoord !== b.layerCoord) {
          return a.layerCoord * axisViewZ - b.layerCoord * axisViewZ;
        }
        return b.distSq - a.distSq;
      });
    } else {
      prepared.sort((a, b) => b.distSq - a.distSq);
    }

    if (this.phase === "assembling" && avgChaos > 0.08) {
      this.drawAssembleTrails(ctx, prepared, viewMat, cx, cy, focal, avgChaos);
    }

    const lightDir: Vec3 = { x: -0.44, y: 0.72, z: 0.54 };
    const sheenWave =
      this.phase === "solved" && this.solvedFlash > 0
        ? (1 - this.solvedFlash) * 1.4 - 0.7
        : null;
    const interactive = this.canInteract();

    for (const item of prepared) {
      const viewRot = mulMat3(viewMat, item.rot);
      const viewCenter = transformVec3(viewMat, item.pos);
      const half = CUBIE_HALF * item.scale;

      const visibleQuads: Array<
        ProjectedQuad & { worldNormal: Vec3; faceCenterWorld: Vec3 }
      > = [];

      for (const face of LOCAL_FACES) {
        const normalView = transformVec3(viewRot, face.normal);
        const faceCenterView: Vec3 = {
          x: viewCenter.x + normalView.x * half,
          y: viewCenter.y + normalView.y * half,
          z: viewCenter.z + normalView.z * half,
        };
        const toCam: Vec3 = {
          x: -faceCenterView.x,
          y: -faceCenterView.y,
          z: CAM_DIST - faceCenterView.z,
        };
        const facing =
          normalView.x * toCam.x +
          normalView.y * toCam.y +
          normalView.z * toCam.z;

        if (facing <= 0.002) continue;

        const projected = face.corners.map((corner) => {
          const offsetView = transformVec3(viewRot, {
            x: corner.x * half,
            y: corner.y * half,
            z: corner.z * half,
          });
          const vx = viewCenter.x + offsetView.x;
          const vy = viewCenter.y + offsetView.y;
          const vz = viewCenter.z + offsetView.z;
          const zDepth = Math.max(0.8, CAM_DIST - vz);
          const pScale = focal / zDepth;
          return {
            x: cx + vx * pScale,
            y: cy - vy * pScale,
          };
        }) as [Vec2, Vec2, Vec2, Vec2];

        const center2D: Vec2 = {
          x:
            (projected[0].x +
              projected[1].x +
              projected[2].x +
              projected[3].x) *
            0.25,
          y:
            (projected[0].y +
              projected[1].y +
              projected[2].y +
              projected[3].y) *
            0.25,
        };

        const worldNormal = roundVec3(transformVec3(item.cubie.rot, face.normal));
        const faceCenterWorld: Vec3 = {
          x: item.cubie.grid.x + worldNormal.x * CUBIE_HALF,
          y: item.cubie.grid.y + worldNormal.y * CUBIE_HALF,
          z: item.cubie.grid.z + worldNormal.z * CUBIE_HALF,
        };
        const hitKey = `${item.cubie.grid.x},${item.cubie.grid.y},${item.cubie.grid.z}:${face.key}`;

        const depthSq =
          toCam.x * toCam.x + toCam.y * toCam.y + toCam.z * toCam.z;

        visibleQuads.push({
          points: projected,
          center2D,
          depthSq,
          normalView,
          faceId: item.cubie.stickers[face.key],
          chaos: item.chaos,
          hitKey,
          worldNormal,
          faceCenterWorld,
        });
      }

      visibleQuads.sort((a, b) => b.depthSq - a.depthSq);

      for (const quad of visibleQuads) {
        if (interactive && quad.faceId !== null) {
          this.hitFaces.push({
            key: quad.hitKey,
            points: quad.points,
            cubieGrid: { ...item.cubie.grid },
            worldNormal: quad.worldNormal,
            faceCenterWorld: quad.faceCenterWorld,
          });
        }
        const isHovered = interactive && this.hoveredKey === quad.hitKey;
        this.drawAnimeFace(
          ctx,
          quad,
          lightDir,
          sheenWave,
          cx,
          cy,
          minDim,
          isDark,
          isHovered
        );
      }
    }

    if (
      activeSlice &&
      activeSlice.showSpeedArc &&
      activeSlice.progress > 0.07 &&
      activeSlice.progress < 0.92
    ) {
      this.drawTurnSpeedArcs(
        ctx,
        activeSlice,
        floatY,
        viewMat,
        cx,
        cy,
        focal
      );
    }

    if (this.phase === "solved" && this.solvedFlash > 0) {
      this.drawSolvedSparkles(ctx, cx, cy, minDim, this.solvedFlash);
    }
  }

  private drawFloorShadow(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    minDim: number,
    floatY: number,
    avgChaos: number,
    isDark: boolean
  ) {
    const shadowY = cy + minDim * 0.37;
    const rx = minDim * (0.2 + avgChaos * 0.07) * (1 - floatY * 0.25);
    const ry = rx * 0.27;
    const alpha = (isDark ? 0.42 : 0.16) * (1 - avgChaos * 0.45);

    ctx.save();
    const grad = ctx.createRadialGradient(cx, shadowY, 0, cx, shadowY, rx);
    if (isDark) {
      grad.addColorStop(0, `rgba(6, 16, 18, ${alpha})`);
      grad.addColorStop(0.55, `rgba(24, 96, 82, ${alpha * 0.45})`);
      grad.addColorStop(1, "rgba(6, 16, 18, 0)");
    } else {
      grad.addColorStop(0, `rgba(34, 88, 76, ${alpha})`);
      grad.addColorStop(0.6, `rgba(236, 72, 153, ${alpha * 0.28})`);
      grad.addColorStop(1, "rgba(34, 88, 76, 0)");
    }
    ctx.translate(cx, shadowY);
    ctx.scale(1, ry / rx);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawAssembleTrails(
    ctx: CanvasRenderingContext2D,
    prepared: Array<{ cubie: Cubie; pos: Vec3; chaos: number }>,
    viewMat: Mat3,
    cx: number,
    cy: number,
    focal: number,
    avgChaos: number
  ) {
    ctx.save();
    ctx.lineCap = "round";
    for (let i = 0; i < prepared.length; i += 1) {
      const item = prepared[i];
      if (item.chaos <= 0.05) continue;
      const tailPos: Vec3 = {
        x: item.pos.x + item.cubie.scatterOffset.x * 0.26 * item.chaos,
        y: item.pos.y + item.cubie.scatterOffset.y * 0.26 * item.chaos,
        z: item.pos.z + item.cubie.scatterOffset.z * 0.26 * item.chaos,
      };
      const vHead = transformVec3(viewMat, item.pos);
      const vTail = transformVec3(viewMat, tailPos);
      const pHead = {
        x: cx + (vHead.x * focal) / Math.max(0.8, CAM_DIST - vHead.z),
        y: cy - (vHead.y * focal) / Math.max(0.8, CAM_DIST - vHead.z),
      };
      const pTail = {
        x: cx + (vTail.x * focal) / Math.max(0.8, CAM_DIST - vTail.z),
        y: cy - (vTail.y * focal) / Math.max(0.8, CAM_DIST - vTail.z),
      };

      const grad = ctx.createLinearGradient(pTail.x, pTail.y, pHead.x, pHead.y);
      const isMint = i % 2 === 0;
      grad.addColorStop(0, "rgba(255, 255, 255, 0)");
      grad.addColorStop(
        1,
        isMint
          ? `rgba(52, 211, 153, ${0.42 * avgChaos})`
          : `rgba(244, 114, 182, ${0.42 * avgChaos})`
      );
      ctx.strokeStyle = grad;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(pTail.x, pTail.y);
      ctx.lineTo(pHead.x, pHead.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawAnimeFace(
    ctx: CanvasRenderingContext2D,
    quad: ProjectedQuad,
    lightDir: Vec3,
    sheenWave: number | null,
    cx: number,
    cy: number,
    minDim: number,
    isDark: boolean,
    isHovered: boolean
  ) {
    const ndotl = clamp(
      quad.normalView.x * lightDir.x +
        quad.normalView.y * lightDir.y +
        quad.normalView.z * lightDir.z,
      -1,
      1
    );

    traceRoundedQuad(ctx, quad.points, 0.13);
    ctx.fillStyle = isDark ? "#131926" : "#1B2232";
    ctx.fill();
    ctx.lineWidth = 1.35;
    ctx.lineJoin = "round";
    ctx.strokeStyle = isDark
      ? "rgba(206, 248, 232, 0.24)"
      : "rgba(15, 23, 42, 0.86)";
    ctx.stroke();

    if (!quad.faceId) return;

    const stickerPts = insetQuad(quad.points, STICKER_INSET);
    const palette = FACE_PALETTE[quad.faceId];
    let fillColor = palette.base;
    if (ndotl > 0.56) {
      fillColor = mixHex(palette.base, palette.glow, 0.26);
    } else if (ndotl < 0.08) {
      fillColor = mixHex(palette.base, palette.shade, 0.32);
    } else if (ndotl < 0.28) {
      fillColor = mixHex(palette.base, palette.shade, 0.14);
    }

    traceRoundedQuad(ctx, stickerPts, 0.17);
    ctx.fillStyle = fillColor;
    ctx.fill();

    ctx.save();
    ctx.clip();

    const shift = quad.normalView.x * 0.16 - quad.normalView.y * 0.1;
    const hA = bilerpQuad(stickerPts, 0.05 + shift, 0);
    const hB = bilerpQuad(stickerPts, 0.34 + shift, 0);
    const hC = bilerpQuad(stickerPts, 0.16 + shift, 1);
    const hD = bilerpQuad(stickerPts, -0.06 + shift, 1);

    ctx.fillStyle =
      quad.faceId === "U"
        ? "rgba(255, 255, 255, 0.45)"
        : "rgba(255, 255, 255, 0.24)";
    ctx.beginPath();
    ctx.moveTo(hA.x, hA.y);
    ctx.lineTo(hB.x, hB.y);
    ctx.lineTo(hC.x, hC.y);
    ctx.lineTo(hD.x, hD.y);
    ctx.closePath();
    ctx.fill();

    const rimStart = bilerpQuad(stickerPts, 0.08, 0.11);
    const rimEnd = bilerpQuad(stickerPts, 0.72, 0.11);
    ctx.strokeStyle = "rgba(255, 255, 255, 0.42)";
    ctx.lineWidth = 1.4;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(rimStart.x, rimStart.y);
    ctx.lineTo(rimEnd.x, rimEnd.y);
    ctx.stroke();

    if (sheenWave !== null) {
      const diagCoord =
        (quad.center2D.x - cx + (quad.center2D.y - cy)) / Math.max(1, minDim);
      const dist = Math.abs(diagCoord - sheenWave);
      if (dist < 0.34) {
        const sAlpha = (1 - dist / 0.34) * 0.56;
        const minX = Math.min(stickerPts[0].x, stickerPts[1].x, stickerPts[2].x, stickerPts[3].x);
        const maxX = Math.max(stickerPts[0].x, stickerPts[1].x, stickerPts[2].x, stickerPts[3].x);
        const minY = Math.min(stickerPts[0].y, stickerPts[1].y, stickerPts[2].y, stickerPts[3].y);
        const maxY = Math.max(stickerPts[0].y, stickerPts[1].y, stickerPts[2].y, stickerPts[3].y);
        const sGrad = ctx.createLinearGradient(minX, minY, maxX, maxY);
        sGrad.addColorStop(0, `rgba(52, 211, 153, ${sAlpha})`);
        sGrad.addColorStop(0.5, `rgba(255, 255, 255, ${sAlpha * 1.15})`);
        sGrad.addColorStop(1, `rgba(244, 114, 182, ${sAlpha})`);
        ctx.fillStyle = sGrad;
        ctx.fillRect(minX - 2, minY - 2, maxX - minX + 4, maxY - minY + 4);
      }
    }

    ctx.restore();

    traceRoundedQuad(ctx, stickerPts, 0.17);
    if (isHovered) {
      ctx.fillStyle = "rgba(255, 255, 255, 0.18)";
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = "#FFFFFF";
      ctx.stroke();
    } else {
      ctx.lineWidth = 1.1;
      ctx.strokeStyle = isDark
        ? "rgba(10, 14, 24, 0.42)"
        : "rgba(15, 23, 42, 0.34)";
      ctx.stroke();
    }
  }

  private drawTurnSpeedArcs(
    ctx: CanvasRenderingContext2D,
    slice: { axis: Axis; layer: Layer; angle: number; progress: number; dir: Dir },
    floatY: number,
    viewMat: Mat3,
    cx: number,
    cy: number,
    focal: number
  ) {
    const fade = Math.sin(slice.progress * Math.PI);
    const arcConfigs = [
      { radius: 1.94, offset: 0.25, span: 0.85, color: `rgba(52, 211, 153, ${0.72 * fade})`, width: 2.8 },
      { radius: 2.08, offset: -0.15, span: 0.7, color: `rgba(244, 114, 182, ${0.68 * fade})`, width: 2.2 },
    ];

    ctx.save();
    ctx.lineCap = "round";

    for (const cfg of arcConfigs) {
      ctx.strokeStyle = cfg.color;
      ctx.lineWidth = cfg.width;
      ctx.beginPath();
      const steps = 14;
      for (let i = 0; i <= steps; i += 1) {
        const t = i / steps;
        const a = slice.angle + cfg.offset - slice.dir * cfg.span * t;
        const cosA = Math.cos(a);
        const sinA = Math.sin(a);
        let wp: Vec3;
        if (slice.axis === "x") {
          wp = { x: slice.layer * 0.96, y: cosA * cfg.radius + floatY, z: sinA * cfg.radius };
        } else if (slice.axis === "y") {
          wp = { x: sinA * cfg.radius, y: slice.layer * 0.96 + floatY, z: cosA * cfg.radius };
        } else {
          wp = { x: cosA * cfg.radius, y: sinA * cfg.radius + floatY, z: slice.layer * 0.96 };
        }
        const vp = transformVec3(viewMat, wp);
        const sc = focal / Math.max(0.8, CAM_DIST - vp.z);
        const sx = cx + vp.x * sc;
        const sy = cy - vp.y * sc;
        if (i === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      }
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawSolvedSparkles(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    minDim: number,
    flash: number
  ) {
    const elapsed = 1 - flash;
    const spread = minDim * (0.33 + elapsed * 0.08);
    for (const s of this.sparkles) {
      const local = clamp((elapsed - s.phase) / 0.65, 0, 1);
      if (local <= 0 || local >= 1) continue;
      const alpha = Math.sin(local * Math.PI) * 0.92;
      const radius = s.size * (0.5 + Math.sin(local * Math.PI) * 0.75);
      drawFourPointStar(
        ctx,
        cx + s.x * spread,
        cy + s.y * spread,
        radius,
        alpha,
        s.color
      );
    }
  }
}
