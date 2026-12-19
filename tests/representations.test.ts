import { describe, expect, it } from 'vitest';
import {
  fromAxisAngle,
  fromRotationVector,
  toAxisAngle,
  toRotationVector,
} from '../src/math/axisangle';
import { exportAs } from '../src/math/export';
import { checkMatrix, fromMatrix, jacobiEigen, toMatrix, type Mat3 } from '../src/math/matrix';
import {
  angularDistance,
  canonical,
  multiply,
  normalize,
  rotateVector,
  type Quat,
} from '../src/math/quat';
import { decodeState, DEFAULT_STATE, encodeState, parseQuaternion } from '../src/math/state';

function randomQuats(n: number): Quat[] {
  let s = 12345;
  const r = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648) * 2 - 1;
  const out: Quat[] = [
    { w: 1, x: 0, y: 0, z: 0 },
    { w: 0, x: 1, y: 0, z: 0 }, // 180° about x
    { w: 0, x: 0, y: 0, z: 1 },
    { w: 0, x: Math.SQRT1_2, y: Math.SQRT1_2, z: 0 },
    { w: 1e-9, x: 0, y: 1, z: 0 },
  ];
  while (out.length < n) out.push(normalize({ w: r(), x: r(), y: r(), z: r() }));
  return out;
}

describe('quaternion basics', () => {
  it('normalize handles zero and NaN by returning identity', () => {
    expect(normalize({ w: 0, x: 0, y: 0, z: 0 })).toEqual({ w: 1, x: 0, y: 0, z: 0 });
    expect(normalize({ w: NaN, x: 0, y: 0, z: 0 })).toEqual({ w: 1, x: 0, y: 0, z: 0 });
  });
  it('canonical keeps w ≥ 0 and does not change the rotation', () => {
    for (const q of randomQuats(50)) {
      const c = canonical(q);
      expect(c.w).toBeGreaterThanOrEqual(0);
      expect(angularDistance(q, c)).toBeLessThan(1e-7);
    }
  });
  it('composition applies the right operand first', () => {
    const qx = fromAxisAngle([1, 0, 0], Math.PI / 2);
    const qz = fromAxisAngle([0, 0, 1], Math.PI / 2);
    // rotate y by qx → z, then by qz → stays z
    const v = rotateVector(multiply(qz, qx), [0, 1, 0]);
    expect(v[0]).toBeCloseTo(0);
    expect(v[1]).toBeCloseTo(0);
    expect(v[2]).toBeCloseTo(1);
  });
});

describe('matrix', () => {
  it('round-trips through the matrix', () => {
    for (const q of randomQuats(300)) {
      const back = fromMatrix(toMatrix(q));
      expect(angularDistance(q, back)).toBeLessThan(1e-7);
      expect(checkMatrix(toMatrix(q)).isRotation).toBe(true);
    }
  });
  it('columns of the matrix are the rotated body axes', () => {
    for (const q of randomQuats(20)) {
      const m = toMatrix(q);
      const x = rotateVector(q, [1, 0, 0]);
      expect(m[0]).toBeCloseTo(x[0], 12);
      expect(m[3]).toBeCloseTo(x[1], 12);
      expect(m[6]).toBeCloseTo(x[2], 12);
    }
  });
  it('projects a sloppy, hand-rounded matrix onto the nearest rotation', () => {
    const q = normalize({ w: 0.9, x: 0.1, y: -0.3, z: 0.2 });
    const m = toMatrix(q).map((v) => Math.round(v * 100) / 100) as Mat3;
    expect(checkMatrix(m).isRotation).toBe(false);
    expect(angularDistance(fromMatrix(m), q)).toBeLessThan(0.02);
  });
  it('flags a reflection', () => {
    const m: Mat3 = [1, 0, 0, 0, 1, 0, 0, 0, -1];
    const c = checkMatrix(m);
    expect(c.det).toBeCloseTo(-1);
    expect(c.isRotation).toBe(false);
  });
  it('jacobiEigen diagonalises a symmetric matrix', () => {
    const A = [
      [4, 1, 2, 0.5],
      [1, 3, 0, 1],
      [2, 0, 5, 1],
      [0.5, 1, 1, 2],
    ];
    const { values, vectors } = jacobiEigen(A);
    for (let k = 0; k < 4; k++) {
      const v = vectors.map((r) => r[k]);
      const Av = A.map((row) => row.reduce((acc, a, j) => acc + a * v[j], 0));
      Av.forEach((x, i) => expect(x).toBeCloseTo(values[k] * v[i], 9));
    }
  });
});

describe('axis-angle', () => {
  it('round-trips', () => {
    for (const q of randomQuats(300)) {
      const { axis, angle } = toAxisAngle(q);
      expect(angle).toBeGreaterThanOrEqual(0);
      expect(angle).toBeLessThanOrEqual(Math.PI + 1e-12);
      expect(Math.hypot(...axis)).toBeCloseTo(1, 12);
      expect(angularDistance(q, fromAxisAngle(axis, angle))).toBeLessThan(1e-7);
      expect(angularDistance(q, fromRotationVector(toRotationVector(q)))).toBeLessThan(1e-7);
    }
  });
  it('identity has angle 0 and a zero axis means identity', () => {
    expect(toAxisAngle({ w: 1, x: 0, y: 0, z: 0 }).angle).toBe(0);
    expect(fromAxisAngle([0, 0, 0], 1)).toEqual({ w: 1, x: 0, y: 0, z: 0 });
  });
  it('accepts an un-normalised axis', () => {
    const a = fromAxisAngle([0, 0, 5], Math.PI / 2);
    expect(angularDistance(a, fromAxisAngle([0, 0, 1], Math.PI / 2))).toBeLessThan(1e-12);
  });
});

describe('url state', () => {
  it('round-trips', () => {
    const s = {
      ...DEFAULT_STATE,
      q: normalize({ w: 0.5, x: -0.5, y: 0.5, z: 0.5 }),
      sequence: 'ZYZ' as const,
      frame: 'intrinsic' as const,
      unit: 'rad' as const,
      order: 'wxyz' as const,
    };
    const d = decodeState(encodeState(s));
    expect(d.sequence).toBe('ZYZ');
    expect(d.frame).toBe('intrinsic');
    expect(d.unit).toBe('rad');
    expect(d.order).toBe('wxyz');
    expect(angularDistance(d.q, s.q)).toBeLessThan(1e-7);
  });
  it('falls back to defaults on junk', () => {
    expect(decodeState('#q=a,b&seq=QQQ&frame=no&unit=grad')).toEqual(DEFAULT_STATE);
  });
});

describe('parseQuaternion', () => {
  it('reads labelled input in any order', () => {
    expect(parseQuaternion('x: 0.1\ny: 0.2\nz: 0.3\nw: 0.9', 'wxyz')).toEqual({
      w: 0.9,
      x: 0.1,
      y: 0.2,
      z: 0.3,
    });
    expect(parseQuaternion('Quaternion(w=1, x=0, y=0, z=0)', 'xyzw')).toEqual({
      w: 1,
      x: 0,
      y: 0,
      z: 0,
    });
  });
  it('reads bare numbers in the chosen order', () => {
    expect(parseQuaternion('[0, 0, 0.7071, 0.7071]', 'xyzw')).toEqual({
      x: 0,
      y: 0,
      z: 0.7071,
      w: 0.7071,
    });
    expect(parseQuaternion('1 0 0 0', 'wxyz')).toEqual({ w: 1, x: 0, y: 0, z: 0 });
    expect(parseQuaternion('1e-3, -2, 3, 4', 'wxyz')).toEqual({ w: 0.001, x: -2, y: 3, z: 4 });
  });
  it('rejects anything that is not four numbers', () => {
    expect(parseQuaternion('1 2 3', 'wxyz')).toBeNull();
    expect(parseQuaternion('hello', 'wxyz')).toBeNull();
  });
});

describe('export', () => {
  const q = normalize({ w: 0.9238795, x: 0, y: 0, z: 0.3826834 }); // 45° yaw
  const conv = { sequence: 'XYZ' as const, frame: 'extrinsic' as const };
  it('JSON is valid and complete', () => {
    const j = JSON.parse(exportAs('json', q, conv, 'deg'));
    expect(j.euler.angles[2]).toBeCloseTo(45, 5);
    expect(j.matrix).toHaveLength(3);
    expect(j.axis_angle.axis[2]).toBeCloseTo(1, 6);
  });
  it('NumPy uses scalar-last quaternions and lowercase for extrinsic', () => {
    const s = exportAs('numpy', q, conv, 'deg');
    expect(s).toContain('R.from_quat([0, 0, 0.382683');
    expect(s).toContain('as_euler("xyz", degrees=True)');
  });
  it('Eigen uses scalar-first constructor', () => {
    expect(exportAs('eigen', q, conv, 'rad')).toContain('Eigen::Quaterniond q(0.9238');
  });
  it('ROS lists x, y, z, w', () => {
    expect(exportAs('ros', q, conv, 'rad')).toMatch(/x: 0\ny: 0\nz: 0\.38/);
  });
});
