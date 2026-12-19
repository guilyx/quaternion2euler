/**
 * Unit quaternions, Hamilton convention, active rotations:
 * v' = q v q*, and q = [w, x, y, z] with w the scalar part.
 * Composition: (a * b) applies b first, then a.
 */
export interface Quat {
  w: number;
  x: number;
  y: number;
  z: number;
}

export type Vec3 = [number, number, number];

export const IDENTITY: Quat = Object.freeze({ w: 1, x: 0, y: 0, z: 0 });

export function quat(w: number, x: number, y: number, z: number): Quat {
  return { w, x, y, z };
}

export function norm(q: Quat): number {
  return Math.hypot(q.w, q.x, q.y, q.z);
}

/** Normalise; a zero (or non-finite) quaternion falls back to identity. */
export function normalize(q: Quat): Quat {
  const n = norm(q);
  if (!Number.isFinite(n) || n < 1e-12) return { ...IDENTITY };
  return { w: q.w / n, x: q.x / n, y: q.y / n, z: q.z / n };
}

export function multiply(a: Quat, b: Quat): Quat {
  return {
    w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
    x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
    y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
    z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w,
  };
}

export function conjugate(q: Quat): Quat {
  return { w: q.w, x: -q.x, y: -q.y, z: -q.z };
}

export function negate(q: Quat): Quat {
  return { w: -q.w, x: -q.x, y: -q.y, z: -q.z };
}

/** q and −q are the same rotation; pick the one with w ≥ 0. */
export function canonical(q: Quat): Quat {
  if (q.w > 0) return q;
  if (q.w < 0) return negate(q);
  // w == 0: make the first non-zero vector component positive
  const first = [q.x, q.y, q.z].find((c) => c !== 0) ?? 0;
  return first < 0 ? negate(q) : q;
}

export function dot(a: Quat, b: Quat): number {
  return a.w * b.w + a.x * b.x + a.y * b.y + a.z * b.z;
}

/** Angle in radians between two rotations, in [0, π]. */
export function angularDistance(a: Quat, b: Quat): number {
  const d = Math.min(1, Math.abs(dot(normalize(a), normalize(b))));
  return 2 * Math.acos(d);
}

/** Rotation of `angle` radians about a principal axis (0 = x, 1 = y, 2 = z). */
export function axisQuat(axis: 0 | 1 | 2, angle: number): Quat {
  const s = Math.sin(angle / 2);
  const c = Math.cos(angle / 2);
  return { w: c, x: axis === 0 ? s : 0, y: axis === 1 ? s : 0, z: axis === 2 ? s : 0 };
}

export function rotateVector(q: Quat, v: Vec3): Vec3 {
  const p: Quat = { w: 0, x: v[0], y: v[1], z: v[2] };
  const r = multiply(multiply(q, p), conjugate(q));
  return [r.x, r.y, r.z];
}
