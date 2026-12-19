# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added

- Contributing guide, code of conduct, security policy, issue forms and pull request template.
- ESLint and Prettier, with `npm run check` running typecheck, lint, format check and tests.
- Dependabot for npm and GitHub Actions.

## [2.0.0] - 2026-12-19

### Added

- Live conversion between quaternion, Euler angles, rotation matrix and axis-angle.
- All 24 Euler conventions (12 sequences, intrinsic or extrinsic), in degrees or radians.
- Gimbal-lock warning, quaternion normalisation and projection of skewed matrices.
- Draggable three.js 3D view with keyboard nudging.
- Copy as JSON, NumPy / SciPy, ROS `geometry_msgs` and Eigen.
- Shareable state in the URL hash.
- Light and dark themes, phone layout.
- Vitest suite covering round-trips for every convention and near-gimbal-lock cases.
- CI and GitHub Pages deployment through Actions.

### Changed

- Rewritten in TypeScript with Vite.

### Removed

- The original vanilla JavaScript page.

## [1.x] - 2023

- Original minimal quaternion to and from Euler converter page.

[Unreleased]: https://github.com/guilyx/quaternion2euler/compare/master...HEAD
[2.0.0]: https://github.com/guilyx/quaternion2euler/pull/1
