import { describe, expect, it } from 'vitest';
import {
  SEQUENCES,
  fromEuler,
  gimbalMargin,
  isProper,
  singularities,
  toEuler,
  wrap,
  type EulerConvention,
  type Frame,
} from '../src/math/euler';
import { toMatrix, type Mat3 } from '../src/math/matrix';
import { angularDistance, type Vec3 } from '../src/math/quat';

const FRAMES: Frame[] = ['intrinsic', 'extrinsic'];
const CONVENTIONS: EulerConvention[] = SEQUENCES.flatMap((sequence) =>
  FRAMES.map((frame) => ({ sequence, frame })),
);
const deg = (d: number) => (d * Math.PI) / 180;

// Independent reference: elementary rotation matrices multiplied directly.
function elementary(axis: string, a: number): number[][] {
  const c = Math.cos(a);
  const s = Math.sin(a);
  if (axis === 'X')
    return [
      [1, 0, 0],
      [0, c, -s],
      [0, s, c],
    ];
  if (axis === 'Y')
    return [
      [c, 0, s],
      [0, 1, 0],
      [-s, 0, c],
    ];
  return [
    [c, -s, 0],
    [s, c, 0],
    [0, 0, 1],
  ];
}
function mul(a: number[][], b: number[][]): number[][] {
  return a.map((row) => [0, 1, 2].map((j) => row.reduce((acc, v, k) => acc + v * b[k][j], 0)));
}
function reference(angles: Vec3, { sequence, frame }: EulerConvention): number[] {
  const [A, B, C] = [0, 1, 2].map((i) => elementary(sequence[i], angles[i]));
  const m = frame === 'intrinsic' ? mul(mul(A, B), C) : mul(mul(C, B), A);
  return m.flat();
}
function expectMatrixClose(a: Mat3 | number[], b: number[], tol = 1e-9) {
  for (let i = 0; i < 9; i++) expect(Math.abs(a[i] - b[i])).toBeLessThan(tol);
}

// Deterministic pseudo-random angles
function* rng(seed: number) {
  let s = seed;
  for (;;) {
    s = (s * 1664525 + 1013904223) % 4294967296;
    yield s / 4294967296;
  }
}

function sampleAngles(seq: string, gen: Generator<number>): Vec3 {
  const r = () => gen.next().value as number;
  const middle = seq[0] === seq[2] ? r() * Math.PI : (r() - 0.5) * Math.PI;
  return [(r() * 2 - 1) * Math.PI, middle, (r() * 2 - 1) * Math.PI];
}

describe('fromEuler matches elementary rotation products', () => {
  for (const conv of CONVENTIONS) {
    it(`${conv.frame} ${conv.sequence}`, () => {
      const gen = rng(42);
      for (let n = 0; n < 50; n++) {
        const a = sampleAngles(conv.sequence, gen);
        expectMatrixClose(toMatrix(fromEuler(a, conv)), reference(a, conv));
      }
    });
  }
});

describe('toEuler ∘ fromEuler round-trips', () => {
  for (const conv of CONVENTIONS) {
    it(`${conv.frame} ${conv.sequence}: recovers the same angles away from gimbal lock`, () => {
      const gen = rng(7);
      for (let n = 0; n < 200; n++) {
        const a = sampleAngles(conv.sequence, gen);
        if (gimbalMargin(conv.sequence, a[1]) < 1e-3) continue;
        const { angles, degenerate } = toEuler(fromEuler(a, conv), conv);
        expect(degenerate).toBe(false);
        for (let i = 0; i < 3; i++) expect(Math.abs(wrap(angles[i] - a[i]))).toBeLessThan(1e-9);
      }
    });

    it(`${conv.frame} ${conv.sequence}: middle angle stays in its canonical range`, () => {
      const gen = rng(99);
      for (let n = 0; n < 200; n++) {
        const q = fromEuler(sampleAngles(conv.sequence, gen).map((x) => x * 3) as Vec3, conv);
        const { angles } = toEuler(q, conv);
        if (isProper(conv.sequence)) {
          expect(angles[1]).toBeGreaterThanOrEqual(-1e-12);
          expect(angles[1]).toBeLessThanOrEqual(Math.PI + 1e-12);
        } else {
          expect(Math.abs(angles[1])).toBeLessThanOrEqual(Math.PI / 2 + 1e-12);
        }
      }
    });

    it(`${conv.frame} ${conv.sequence}: same rotation near and at gimbal lock`, () => {
      const offsets = [
        0,
        1e-12,
        -1e-12,
        1e-9,
        -1e-9,
        1e-7,
        -1e-7,
        1e-5,
        -1e-5,
        1e-3,
        -1e-3,
        deg(0.5),
      ];
      for (const sing of singularities(conv.sequence)) {
        for (const off of offsets) {
          for (const [a, c] of [
            [deg(30), deg(-50)],
            [deg(-170), deg(120)],
            [deg(90), deg(90)],
            [0, 0],
          ]) {
            const middle = sing + off;
            const q = fromEuler([a, middle, c], conv);
            const back = toEuler(q, conv);
            const q2 = fromEuler(back.angles, conv);
            expect(angularDistance(q, q2)).toBeLessThan(1e-7);
            expectMatrixClose(toMatrix(q2), reference([a, middle, c], conv), 1e-7);
          }
        }
      }
    });

    it(`${conv.frame} ${conv.sequence}: exact gimbal lock is flagged and puts the third angle at 0`, () => {
      for (const sing of singularities(conv.sequence)) {
        const q = fromEuler([deg(40), sing, deg(25)], conv);
        const r = toEuler(q, conv);
        expect(r.degenerate).toBe(true);
        expect(r.angles[2]).toBe(0);
      }
    });
  }
});

describe('named conventions', () => {
  it('ROS rpy (extrinsic XYZ) equals intrinsic ZYX with the angles reversed', () => {
    const rpy: Vec3 = [deg(10), deg(20), deg(30)];
    const a = fromEuler(rpy, { sequence: 'XYZ', frame: 'extrinsic' });
    const b = fromEuler([rpy[2], rpy[1], rpy[0]], { sequence: 'ZYX', frame: 'intrinsic' });
    expect(angularDistance(a, b)).toBeLessThan(1e-12);
  });

  it('yaw of 90° in ROS rpy turns x into y', () => {
    const m = toMatrix(fromEuler([0, 0, deg(90)], { sequence: 'XYZ', frame: 'extrinsic' }));
    // first column = where the body x axis points
    expectMatrixClose([m[0], m[3], m[6], 0, 0, 0, 0, 0, 0], [0, 1, 0, 0, 0, 0, 0, 0, 0]);
  });

  it('matches a known value from the old converter (q = [x,y,z,w] = [0.1, 0.2, 0.3, 0.927])', () => {
    // Previous app used the ROS rpy formulas; keep their answers.
    const q = { w: 0.927, x: 0.1, y: 0.2, z: 0.3 };
    const { angles } = toEuler(q, { sequence: 'XYZ', frame: 'extrinsic' });
    const n = Math.hypot(0.1, 0.2, 0.3, 0.927);
    const [x, y, z, w] = [0.1, 0.2, 0.3, 0.927].map((v) => v / n);
    const roll = Math.atan2(2 * (w * x + y * z), 1 - 2 * (x * x + y * y));
    const pitch = Math.asin(2 * (w * y - z * x));
    const yaw = Math.atan2(2 * (w * z + x * y), 1 - 2 * (y * y + z * z));
    expect(angles[0]).toBeCloseTo(roll, 12);
    expect(angles[1]).toBeCloseTo(pitch, 12);
    expect(angles[2]).toBeCloseTo(yaw, 12);
  });
});

describe('gimbalMargin', () => {
  it('is zero on the singularity and grows away from it', () => {
    expect(gimbalMargin('XYZ', Math.PI / 2)).toBeCloseTo(0);
    expect(gimbalMargin('XYZ', 0)).toBeCloseTo(Math.PI / 2);
    expect(gimbalMargin('ZYZ', 0)).toBeCloseTo(0);
    expect(gimbalMargin('ZYZ', Math.PI / 2)).toBeCloseTo(Math.PI / 2);
  });
});
