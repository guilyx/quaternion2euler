import { SEQUENCES, type Frame, type Sequence } from "./euler";
import type { Unit } from "./export";
import { IDENTITY, normalize, type Quat } from "./quat";

export type QuatOrder = "wxyz" | "xyzw";

export interface AppState {
  q: Quat;
  sequence: Sequence;
  frame: Frame;
  unit: Unit;
  order: QuatOrder;
}

/** ROS / URDF roll-pitch-yaw by default: what most people pasting a quaternion here want. */
export const DEFAULT_STATE: AppState = {
  q: IDENTITY,
  sequence: "XYZ",
  frame: "extrinsic",
  unit: "deg",
  order: "xyzw",
};

/** Serialise into a URL hash like `#q=1,0,0,0&seq=XYZ&frame=extrinsic&unit=deg&order=xyzw` (q is always w,x,y,z). */
export function encodeState(s: AppState): string {
  const n = (v: number) => {
    const t = v.toFixed(8).replace(/0+$/, "").replace(/\.$/, "");
    return t === "-0" ? "0" : t;
  };
  const p = new URLSearchParams();
  p.set("q", [s.q.w, s.q.x, s.q.y, s.q.z].map(n).join(","));
  p.set("seq", s.sequence);
  p.set("frame", s.frame);
  p.set("unit", s.unit);
  p.set("order", s.order);
  return "#" + p.toString().replace(/%2C/g, ",");
}

/** Lenient: anything missing or invalid falls back to the default. */
export function decodeState(hash: string): AppState {
  const p = new URLSearchParams(hash.replace(/^#/, ""));
  const s: AppState = { ...DEFAULT_STATE };
  const parts = (p.get("q") ?? "").split(",").map(Number);
  if (parts.length === 4 && parts.every(Number.isFinite)) {
    s.q = normalize({ w: parts[0], x: parts[1], y: parts[2], z: parts[3] });
  }
  const seq = (p.get("seq") ?? "").toUpperCase();
  if ((SEQUENCES as readonly string[]).includes(seq)) s.sequence = seq as Sequence;
  const frame = p.get("frame");
  if (frame === "intrinsic" || frame === "extrinsic") s.frame = frame;
  const unit = p.get("unit");
  if (unit === "deg" || unit === "rad") s.unit = unit;
  const order = p.get("order");
  if (order === "wxyz" || order === "xyzw") s.order = order;
  return s;
}

/**
 * Parse a pasted quaternion such as "[0, 0, 0.7071, 0.7071]", "x: 0\ny: 0 ...", or
 * "w=1 x=0 y=0 z=0". Labelled input wins; bare numbers are read in `order`.
 */
export function parseQuaternion(text: string, order: QuatOrder): Quat | null {
  const labelled: Partial<Record<"w" | "x" | "y" | "z", number>> = {};
  const re = /\b([wxyz])\s*[:=]\s*(-?\d*\.?\d+(?:e[-+]?\d+)?)/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) labelled[m[1].toLowerCase() as "w"] = Number(m[2]);
  if (["w", "x", "y", "z"].every((k) => k in labelled)) {
    return { w: labelled.w!, x: labelled.x!, y: labelled.y!, z: labelled.z! };
  }
  const nums = text.match(/-?\d*\.?\d+(?:e[-+]?\d+)?/gi)?.map(Number) ?? [];
  if (nums.length !== 4 || !nums.every(Number.isFinite)) return null;
  const [a, b, c, d] = nums;
  return order === "wxyz" ? { w: a, x: b, y: c, z: d } : { x: a, y: b, z: c, w: d };
}
