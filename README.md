# quaternion2euler

One rotation, every way of writing it. Edit a quaternion, Euler angles, a rotation
matrix or an axis-angle and the other three follow, with a 3D view of the body frame
you can drag.

**Live:** https://guilyx.github.io/quaternion2euler/

## What it does

- **Quaternion** in `x y z w` (ROS, SciPy, Eigen `coeffs()`) or `w x y z` order. Non-unit
  input is shown as typed and used normalised; `negate` flips to −q, the same rotation.
  Paste anything that looks like a quaternion: `[0, 0, 0.7071, 0.7071]`, a ROS message
  (`x: … y: … z: … w: …`), or `Quaternion(w=…, …)`.
- **Euler angles** in all 24 conventions: the 6 Tait–Bryan and 6 proper sequences, each
  intrinsic or extrinsic, in degrees or radians. Defaults to extrinsic XYZ, which is ROS / URDF
  roll-pitch-yaw.
- **Gimbal lock** is flagged within 2° of the singular middle angle. On the singularity the third
  angle is set to 0 and the first carries the rotation.
- **Rotation matrix** you can edit. A rounded, skewed or reflected matrix is projected onto the
  nearest rotation (Bar-Itzhack's method) and the status line says how far off it was.
- **Axis-angle** plus the rotation vector (`as_rotvec`, `cv::Rodrigues`).
- **3D view**: right-handed, z up. Drag to rotate (arcball), or focus it and use the arrow keys
  and Page Up / Down to nudge about the world axes; hold Shift for 1° steps.
- **Copy as** JSON, NumPy / SciPy, ROS `geometry_msgs` (Python and C++ / tf2) or Eigen.
- **Shareable state** in the URL hash: `#q=w,x,y,z&seq=XYZ&frame=extrinsic&unit=deg&order=xyzw`.
- Light and dark themes, keyboard accessible, works on a phone.

## Conventions

Hamilton quaternions, active rotations: `v' = q v q*`, and `q1 * q2` applies `q2` first. Matrix
columns are the body axes expressed in the world frame. Intrinsic `ABC` with angles `(a, b, c)` is
the same rotation as extrinsic `CBA` with `(c, b, a)`.

Euler extraction uses the direct quaternion method of Bernardes & Viollet, *Quaternion to Euler
angles conversion: A direct, general and computationally efficient method*, PLoS ONE 17(11), 2022.
It works on the quaternion without an `asin`, so it stays accurate right up to gimbal lock.

## Development

```bash
npm install
npm run dev          # http://localhost:5173
npm test             # vitest: round-trips for every convention, gimbal lock, matrix projection
npm run typecheck
npm run build        # static site in dist/
npm run build:single # one self-contained index.html in dist-single/
```

Vanilla TypeScript and three.js, built with Vite. The math lives in `src/math/` with no DOM
dependencies; `src/main.ts` wires the UI and `src/ui/viewport.ts` draws the 3D view.

Deployed to GitHub Pages by `.github/workflows/pages.yml` on every push to `master`.

## License

MIT
