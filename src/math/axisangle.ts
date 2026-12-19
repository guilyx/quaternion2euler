import { normalize, type Quat, type Vec3 } from "./quat";

export interface AxisAngle {
  /** Unit axis. */
  axis: Vec3;
  /** Radians, in [0, π]. */
  angle: number;
}

export function toAxisAngle(qIn: Quat): AxisAngle {
  let q = normalize(qIn);
  if (q.w < 0) q = { w: -q.w, x: -q.x, y: -q.y, z: -q.z }; // keep angle in [0, π]
  const s = Math.hypot(q.x, q.y, q.z);
  const angle = 2 * Math.atan2(s, q.w);
  if (s < 1e-12) return { axis: [1, 0, 0], angle: 0 };
  return { axis: [q.x / s, q.y / s, q.z / s], angle };
}

/** Any non-zero axis is accepted and normalised; a zero axis means no rotation. */
export function fromAxisAngle(axis: Vec3, angle: number): Quat {
  const n = Math.hypot(...axis);
  if (!Number.isFinite(n) || n < 1e-12) return { w: 1, x: 0, y: 0, z: 0 };
  const s = Math.sin(angle / 2) / n;
  return normalize({ w: Math.cos(angle / 2), x: axis[0] * s, y: axis[1] * s, z: axis[2] * s });
}

/** Rotation vector (axis × angle), as used by scipy `as_rotvec` and OpenCV `Rodrigues`. */
export function toRotationVector(q: Quat): Vec3 {
  const { axis, angle } = toAxisAngle(q);
  return [axis[0] * angle, axis[1] * angle, axis[2] * angle];
}

export function fromRotationVector(v: Vec3): Quat {
  const angle = Math.hypot(...v);
  return fromAxisAngle(angle < 1e-12 ? [1, 0, 0] : v, angle);
}
