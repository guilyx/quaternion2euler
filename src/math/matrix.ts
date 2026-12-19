import { canonical, normalize, type Quat } from './quat';

/** Row-major 3×3: [m00, m01, m02, m10, ..., m22]. Columns are the body axes in world coordinates. */
export type Mat3 = [number, number, number, number, number, number, number, number, number];

export function toMatrix(qIn: Quat): Mat3 {
  const { w, x, y, z } = normalize(qIn);
  return [
    1 - 2 * (y * y + z * z),
    2 * (x * y - w * z),
    2 * (x * z + w * y),
    2 * (x * y + w * z),
    1 - 2 * (x * x + z * z),
    2 * (y * z - w * x),
    2 * (x * z - w * y),
    2 * (y * z + w * x),
    1 - 2 * (x * x + y * y),
  ];
}

export function determinant(m: Mat3): number {
  return (
    m[0] * (m[4] * m[8] - m[5] * m[7]) -
    m[1] * (m[3] * m[8] - m[5] * m[6]) +
    m[2] * (m[3] * m[7] - m[4] * m[6])
  );
}

/** Frobenius norm of (MᵀM − I): 0 for a perfect rotation. */
export function orthogonalityError(m: Mat3): number {
  let s = 0;
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      let v = 0;
      for (let k = 0; k < 3; k++) v += m[k * 3 + r] * m[k * 3 + c];
      v -= r === c ? 1 : 0;
      s += v * v;
    }
  }
  return Math.sqrt(s);
}

export interface MatrixCheck {
  det: number;
  orthoError: number;
  isRotation: boolean;
}

export function checkMatrix(m: Mat3, tol = 1e-6): MatrixCheck {
  const det = determinant(m);
  const orthoError = orthogonalityError(m);
  return { det, orthoError, isRotation: Math.abs(det - 1) < tol && orthoError < tol };
}

/**
 * Matrix → quaternion, also for matrices that are only approximately a rotation
 * (typed in by hand, rounded, or slightly skewed).
 *
 * Bar-Itzhack (2000): the quaternion of the nearest rotation, in the Frobenius sense,
 * is the eigenvector of the symmetric 4×4 matrix K with the largest eigenvalue.
 * For an exact rotation this is the same answer as Shepperd's method.
 */
export function fromMatrix(m: Mat3): Quat {
  const [m00, m01, m02, m10, m11, m12, m20, m21, m22] = m;
  // K = 1/3 * [[m00-m11-m22, m10+m01, m20+m02, m21-m12], ...] in (x, y, z, w) order
  const K = [
    [m00 - m11 - m22, m10 + m01, m20 + m02, m21 - m12],
    [m10 + m01, m11 - m00 - m22, m21 + m12, m02 - m20],
    [m20 + m02, m21 + m12, m22 - m00 - m11, m10 - m01],
    [m21 - m12, m02 - m20, m10 - m01, m00 + m11 + m22],
  ].map((row) => row.map((v) => v / 3));
  const { vectors, values } = jacobiEigen(K);
  let best = 0;
  for (let i = 1; i < 4; i++) if (values[i] > values[best]) best = i;
  const v = vectors.map((row) => row[best]);
  return canonical(normalize({ x: v[0], y: v[1], z: v[2], w: v[3] }));
}

/** Cyclic Jacobi eigen-decomposition for a small symmetric matrix. Columns of `vectors` are eigenvectors. */
export function jacobiEigen(input: number[][]): { values: number[]; vectors: number[][] } {
  const n = input.length;
  const a = input.map((r) => r.slice());
  const v: number[][] = Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j): number => (i === j ? 1 : 0)),
  );
  for (let sweep = 0; sweep < 64; sweep++) {
    let off = 0;
    for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) off += a[p][q] * a[p][q];
    if (off < 1e-30) break;
    for (let p = 0; p < n; p++) {
      for (let q = p + 1; q < n; q++) {
        if (Math.abs(a[p][q]) < 1e-300) continue;
        const theta = (a[q][q] - a[p][p]) / (2 * a[p][q]);
        const t = Math.sign(theta || 1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
        const c = 1 / Math.sqrt(t * t + 1);
        const s = t * c;
        for (let k = 0; k < n; k++) {
          const akp = a[k][p];
          const akq = a[k][q];
          a[k][p] = c * akp - s * akq;
          a[k][q] = s * akp + c * akq;
        }
        for (let k = 0; k < n; k++) {
          const apk = a[p][k];
          const aqk = a[q][k];
          a[p][k] = c * apk - s * aqk;
          a[q][k] = s * apk + c * aqk;
        }
        for (let k = 0; k < n; k++) {
          const vkp = v[k][p];
          const vkq = v[k][q];
          v[k][p] = c * vkp - s * vkq;
          v[k][q] = s * vkp + c * vkq;
        }
      }
    }
  }
  return { values: a.map((r, i) => r[i]), vectors: v };
}
