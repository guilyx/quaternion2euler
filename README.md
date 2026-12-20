# quaternion2euler

One rotation, every way of writing it. Edit a quaternion, Euler angles, a rotation matrix or an
axis-angle and the other three follow, with a 3D view of the body frame you can drag.

[![ci](https://github.com/guilyx/quaternion2euler/actions/workflows/ci.yml/badge.svg)](https://github.com/guilyx/quaternion2euler/actions/workflows/ci.yml)
[![pages](https://github.com/guilyx/quaternion2euler/actions/workflows/pages.yml/badge.svg)](https://github.com/guilyx/quaternion2euler/actions/workflows/pages.yml)
[![license: MIT](https://img.shields.io/badge/license-MIT-8b95f0?style=flat)](LICENSE)
[![live demo](https://img.shields.io/badge/demo-live-8b95f0?style=flat)](https://guilyx.github.io/quaternion2euler/)

<picture>
  <source media="(prefers-color-scheme: light)" srcset="docs/screenshot-light.png">
  <img alt="The converter: a 3D body frame on the left, quaternion, Euler angle and rotation matrix panels on the right" src="docs/screenshot.png">
</picture>

**Live:** https://guilyx.github.io/quaternion2euler/

## Learn from this project

3D rotation representations, Euler conventions and gimbal lock, with the math behind each
conversion. [docs/LEARNING.md](docs/LEARNING.md) has flashcards, the matching interview problems
and exercises.

## Features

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

Euler extraction uses the direct quaternion method of Bernardes & Viollet, _Quaternion to Euler
angles conversion: A direct, general and computationally efficient method_, PLoS ONE 17(11), 2022.
It works on the quaternion without an `asin`, so it stays accurate right up to gimbal lock.

## Quick start

Prerequisites: Node 22 (pinned in `.nvmrc`).

```bash
git clone https://github.com/guilyx/quaternion2euler
cd quaternion2euler
npm ci
npm run dev        # http://localhost:5173
```

## Scripts

| Script                 | What it does                                                                            |
| :--------------------- | :-------------------------------------------------------------------------------------- |
| `npm run dev`          | Start the Vite dev server                                                               |
| `npm run build`        | Typecheck, then build the static site into `dist/`                                      |
| `npm run build:single` | Build one self-contained `index.html` into `dist-single/`                               |
| `npm run preview`      | Serve the production build locally                                                      |
| `npm test`             | Run the vitest suite (round-trips for every convention, gimbal lock, matrix projection) |
| `npm run typecheck`    | Run `tsc --noEmit`                                                                      |
| `npm run lint`         | Run ESLint                                                                              |
| `npm run format`       | Format everything with Prettier                                                         |
| `npm run format:check` | Check formatting without writing                                                        |
| `npm run check`        | Typecheck, lint, format check and tests: run this before a pull request                 |

## Project structure

```
src/
  math/        quaternion, Euler, matrix and axis-angle maths, exports, URL state (no DOM)
  ui/          three.js viewport
  main.ts      wires the panels together
  style.css
tests/         vitest suites
docs/          README screenshots
```

## Deployment

`.github/workflows/pages.yml` builds the site and publishes it to GitHub Pages on every push to
`master`. The repository's Pages source must be set to "GitHub Actions" (Settings, Pages).

## Contributing

Issues and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md) for setup, commit
style and the pull request checklist, and the [Code of Conduct](CODE_OF_CONDUCT.md).

## Security

See [SECURITY.md](SECURITY.md) for how to report a vulnerability privately.

## License

[MIT](LICENSE) © Erwin Lejeune
