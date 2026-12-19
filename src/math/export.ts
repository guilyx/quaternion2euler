import { toAxisAngle, toRotationVector } from './axisangle';
import { toEuler, type EulerConvention } from './euler';
import { toMatrix } from './matrix';
import { canonical, normalize, type Quat } from './quat';

export type ExportFormat = 'json' | 'numpy' | 'ros' | 'eigen';

export const EXPORT_FORMATS: { id: ExportFormat; label: string }[] = [
  { id: 'json', label: 'JSON' },
  { id: 'numpy', label: 'NumPy / SciPy' },
  { id: 'ros', label: 'ROS geometry_msgs' },
  { id: 'eigen', label: 'Eigen (C++)' },
];

export type Unit = 'deg' | 'rad';

/** Fixed-precision, trimmed, and never "-0". */
export function fmt(v: number, digits = 6): string {
  if (!Number.isFinite(v)) return 'NaN';
  let s = v.toFixed(digits);
  if (s.includes('.')) s = s.replace(/0+$/, '').replace(/\.$/, '');
  if (s === '-0') s = '0';
  return s;
}

const toUnit = (rad: number, unit: Unit) => (unit === 'deg' ? (rad * 180) / Math.PI : rad);

export function exportAs(
  format: ExportFormat,
  qIn: Quat,
  conv: EulerConvention,
  unit: Unit,
  digits = 9,
): string {
  const q = canonical(normalize(qIn));
  const f = (v: number) => fmt(v, digits);
  const m = toMatrix(q);
  const e = toEuler(q, conv).angles;
  const aa = toAxisAngle(q);
  const rv = toRotationVector(q);
  const seq = conv.frame === 'intrinsic' ? conv.sequence : conv.sequence.toLowerCase();
  const rows = [0, 1, 2].map((r) => [m[r * 3], m[r * 3 + 1], m[r * 3 + 2]].map(f));

  switch (format) {
    case 'json':
      return JSON.stringify(
        {
          quaternion: { w: +f(q.w), x: +f(q.x), y: +f(q.y), z: +f(q.z) },
          euler: {
            sequence: conv.sequence,
            frame: conv.frame,
            unit,
            angles: e.map((a) => +f(toUnit(a, unit))),
          },
          matrix: rows.map((r) => r.map(Number)),
          axis_angle: { axis: aa.axis.map((v) => +f(v)), angle: +f(toUnit(aa.angle, unit)), unit },
          rotation_vector: rv.map((v) => +f(v)),
        },
        null,
        2,
      );
    case 'numpy':
      return [
        'import numpy as np',
        'from scipy.spatial.transform import Rotation as R',
        '',
        `# scipy quaternions are scalar-last [x, y, z, w]`,
        `r = R.from_quat([${f(q.x)}, ${f(q.y)}, ${f(q.z)}, ${f(q.w)}])`,
        '',
        `# ${conv.frame} ${conv.sequence}: scipy uses uppercase for intrinsic, lowercase for extrinsic`,
        `r.as_euler("${seq}", degrees=${unit === 'deg' ? 'True' : 'False'})  # [${e
          .map((a) => f(toUnit(a, unit)))
          .join(', ')}]`,
        '',
        'matrix = np.array([',
        ...rows.map((r) => `    [${r.join(', ')}],`),
        '])',
        `rotvec = np.array([${rv.map(f).join(', ')}])`,
      ].join('\n');
    case 'ros':
      return [
        '# geometry_msgs/msg/Quaternion',
        `x: ${f(q.x)}`,
        `y: ${f(q.y)}`,
        `z: ${f(q.z)}`,
        `w: ${f(q.w)}`,
        '',
        '# Python (rclpy)',
        'from geometry_msgs.msg import Quaternion',
        `q = Quaternion(x=${f(q.x)}, y=${f(q.y)}, z=${f(q.z)}, w=${f(q.w)})`,
        '',
        '# C++ (rclcpp + tf2)',
        'tf2::Quaternion q;',
        `q.setValue(${f(q.x)}, ${f(q.y)}, ${f(q.z)}, ${f(q.w)});  // x, y, z, w`,
        'geometry_msgs::msg::Quaternion msg = tf2::toMsg(q);',
      ].join('\n');
    case 'eigen': {
      return [
        '#include <Eigen/Geometry>',
        '',
        "// Eigen's constructor is scalar-first (w, x, y, z); coeffs() is stored x, y, z, w",
        `Eigen::Quaterniond q(${f(q.w)}, ${f(q.x)}, ${f(q.y)}, ${f(q.z)});`,
        '',
        'Eigen::Matrix3d R;',
        `R << ${rows.map((r) => r.join(', ')).join(',\n     ')};`,
        '',
        `Eigen::AngleAxisd aa(${f(aa.angle)}, Eigen::Vector3d(${aa.axis.map(f).join(', ')}));`,
      ].join('\n');
    }
  }
}
