import { axisQuat, multiply, normalize, type Quat, type Vec3 } from './quat';

/** Axis sequence, e.g. "ZYX". Six Tait–Bryan (all axes differ) + six proper Euler (first = last). */
export const SEQUENCES = [
  'XYZ',
  'XZY',
  'YXZ',
  'YZX',
  'ZXY',
  'ZYX',
  'XYX',
  'XZX',
  'YXY',
  'YZY',
  'ZXZ',
  'ZYZ',
] as const;
export type Sequence = (typeof SEQUENCES)[number];

/**
 * intrinsic: rotate about the body's axes, which move with each step.
 * extrinsic: rotate about the fixed world axes.
 * Intrinsic ABC with angles (a, b, c) equals extrinsic CBA with angles (c, b, a).
 */
export type Frame = 'intrinsic' | 'extrinsic';

export interface EulerConvention {
  sequence: Sequence;
  frame: Frame;
}

export interface EulerResult {
  /** Angles in radians, in the order of the sequence. */
  angles: Vec3;
  /**
   * True when the middle angle sits exactly on a singularity and the first and third
   * axes coincide; the third angle is then set to 0 and the first carries the rotation.
   */
  degenerate: boolean;
}

const AXIS = { X: 0, Y: 1, Z: 2 } as const;

function axes(seq: Sequence): [0 | 1 | 2, 0 | 1 | 2, 0 | 1 | 2] {
  return [AXIS[seq[0] as 'X'], AXIS[seq[1] as 'X'], AXIS[seq[2] as 'X']];
}

export function isProper(seq: Sequence): boolean {
  return seq[0] === seq[2];
}

/** The middle angle at which this sequence locks: ±90° (Tait–Bryan) or 0°/180° (proper). */
export function singularities(seq: Sequence): number[] {
  return isProper(seq) ? [0, Math.PI] : [-Math.PI / 2, Math.PI / 2];
}

/** Distance (rad) of the middle angle from the nearest singularity. */
export function gimbalMargin(seq: Sequence, middle: number): number {
  return Math.min(...singularities(seq).map((s) => Math.abs(wrap(middle - s))));
}

export function fromEuler(angles: Vec3, { sequence, frame }: EulerConvention): Quat {
  const [i, j, k] = axes(sequence);
  const qa = axisQuat(i, angles[0]);
  const qb = axisQuat(j, angles[1]);
  const qc = axisQuat(k, angles[2]);
  // intrinsic: R = Ri(a) Rj(b) Rk(c);  extrinsic: R = Rk(c) Rj(b) Ri(a)
  const q = frame === 'intrinsic' ? multiply(multiply(qa, qb), qc) : multiply(multiply(qc, qb), qa);
  return normalize(q);
}

/** Wrap to (−π, π]. */
export function wrap(a: number): number {
  let r = a % (2 * Math.PI);
  if (r <= -Math.PI) r += 2 * Math.PI;
  else if (r > Math.PI) r -= 2 * Math.PI;
  return r === 0 ? 0 : r; // no -0 in the UI
}

/**
 * Quaternion → Euler angles for any of the 24 conventions.
 *
 * Bernardes & Viollet, "Quaternion to Euler angles conversion: A direct, general and
 * computationally efficient method", PLoS ONE 17(11), 2022. Works on the quaternion
 * directly (no matrix, no asin clamping), so it stays accurate right up to gimbal lock.
 */
export function toEuler(qIn: Quat, { sequence, frame }: EulerConvention, eps = 1e-9): EulerResult {
  const q = normalize(qIn);
  const comp = [q.x, q.y, q.z];
  const extrinsic = frame === 'extrinsic';
  const [s0, s1, s2] = axes(sequence);
  // The method is written for extrinsic sequences; intrinsic ABC = extrinsic CBA reversed.
  const i: number = extrinsic ? s0 : s2;
  const j: number = s1;
  let k: number = extrinsic ? s2 : s0;

  const symmetric = i === k;
  if (symmetric) k = 3 - i - j;
  const sign = ((i - j) * (j - k) * (k - i)) / 2; // +1 for cyclic (x→y→z), −1 otherwise

  let a: number, b: number, c: number, d: number;
  if (symmetric) {
    a = q.w;
    b = comp[i];
    c = comp[j];
    d = comp[k] * sign;
  } else {
    a = q.w - comp[j];
    b = comp[i] + comp[k] * sign;
    c = comp[j] + q.w;
    d = comp[k] * sign - comp[i];
  }

  const out: Vec3 = [0, 0, 0];
  out[1] = 2 * Math.atan2(Math.hypot(c, d), Math.hypot(a, b));

  const halfSum = Math.atan2(b, a);
  const halfDiff = Math.atan2(d, c);

  let degenerate = false;
  if (Math.abs(out[1]) <= eps) {
    degenerate = true;
    // only θ0 + θ2 is determined
    if (extrinsic) out[0] = 2 * halfSum;
    else out[2] = 2 * halfSum;
  } else if (Math.abs(out[1] - Math.PI) <= eps) {
    degenerate = true;
    // only θ2 − θ0 is determined
    if (extrinsic) out[0] = -2 * halfDiff;
    else out[2] = 2 * halfDiff;
  } else {
    out[0] = halfSum - halfDiff;
    out[2] = halfSum + halfDiff;
  }

  if (!symmetric) {
    out[2] *= sign;
    out[1] -= Math.PI / 2;
  }
  if (!extrinsic) [out[0], out[2]] = [out[2], out[0]];

  return { angles: [wrap(out[0]), wrap(out[1]), wrap(out[2])], degenerate };
}

/** Human names for the common conventions, shown next to the selector. */
export function conventionHint({ sequence, frame }: EulerConvention): string | null {
  const key = `${frame}:${sequence}`;
  const hints: Record<string, string> = {
    'extrinsic:XYZ': 'roll, pitch, yaw · ROS tf, URDF rpy',
    'intrinsic:ZYX': 'yaw, pitch, roll · aerospace, same rotation as ROS rpy',
    'intrinsic:ZYZ': 'classic Euler, robot wrists',
    'intrinsic:ZXZ': 'classic Euler, rigid-body mechanics',
    'intrinsic:XYZ': 'Cardan angles, three.js default',
    'intrinsic:YXZ': 'yaw, pitch, roll · y-up engines (Unity, camera rigs)',
  };
  return hints[key] ?? null;
}
