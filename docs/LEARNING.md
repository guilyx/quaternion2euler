# Learning notes: quaternion2euler

Started as a small quaternion → Euler converter, a robotics side quest to finally get 3D rotations
straight. The rebuild covers every common representation (quaternion, 24 Euler conventions,
rotation matrix, axis-angle) and converts between them both ways. After reading this you should be
able to say what each representation is good for, why gimbal lock happens, and why "roll, pitch,
yaw" means nothing until you name the convention.

![Gimbal lock preset in ROS roll-pitch-yaw (extrinsic XYZ): the input was 30°, 90°, 20° and the app shows 10°, 90°, 0° with a gimbal-lock warning](learning/gimbal-lock.png)

_A real run (`npm run build && npx vite preview`), "gimbal lock" preset. The preset builds the
rotation from (30°, 90°, 20°); reading it back gives (10°, 90°, 0°). Same rotation: at pitch 90°
only `roll − yaw` is defined._

## Concept map

```mermaid
flowchart LR
  Q[Unit quaternion<br/>the hub] --> E[Euler angles<br/>24 conventions]
  E --> Q
  Q --> M[Rotation matrix]
  M -->|nearest rotation<br/>Bar-Itzhack + Jacobi| Q
  Q --> AA[Axis-angle / rotation vector]
  AA --> Q
  E --> G[Gimbal lock<br/>middle angle singular]
  Q --> V[3D view<br/>arcball drag]
```

- **Quaternion algebra.** Hamilton product, conjugate, `q` vs `−q`:
  [`quat.ts`](../src/math/quat.ts#L32), [`canonical`](../src/math/quat.ts#L50).
- **Euler conventions.** Sequence × intrinsic/extrinsic:
  [`fromEuler`](../src/math/euler.ts#L62), [`toEuler`](../src/math/euler.ts#L87).
- **Gimbal lock.** [`singularities`](../src/math/euler.ts#L53),
  [`gimbalMargin`](../src/math/euler.ts#L58), the degenerate branch at
  [L121](../src/math/euler.ts#L121).
- **Rotation matrices.** [`toMatrix`](../src/math/matrix.ts#L6), the orthogonality check
  [`orthogonalityError`](../src/math/matrix.ts#L30).
- **Nearest rotation as an eigenproblem.** [`fromMatrix`](../src/math/matrix.ts#L63) +
  [`jacobiEigen`](../src/math/matrix.ts#L80).
- **Axis-angle and rotation vectors.** [`axisangle.ts`](../src/math/axisangle.ts).
- **Composition in the UI.** Arcball drag and the ±90° presets multiply quaternions:
  [`viewport.ts` L167](../src/ui/viewport.ts#L167).

## Flashcards

<details>
<summary><b>Q:</b> What does a unit quaternion <code>(w, x, y, z)</code> encode?</summary>

**A:** A rotation by angle θ about unit axis **u**: `w = cos(θ/2)`, `(x, y, z) = sin(θ/2)·u`
([`axisQuat`](../src/math/quat.ts#L69), [`fromAxisAngle`](../src/math/axisangle.ts#L20)). It rotates
a vector with `v' = q v q*` ([`rotateVector`](../src/math/quat.ts#L75)).

</details>

<details>
<summary><b>Q:</b> Why are <code>q</code> and <code>−q</code> the same rotation, and how does the app pick one?</summary>

**A:** `q v q*` has `q` twice, so the signs cancel (the half-angle θ/2 vs θ/2 + π). Unit
quaternions cover rotations twice ("double cover"). [`canonical`](../src/math/quat.ts#L50) picks
`w ≥ 0`, and breaks the `w = 0` tie on the first non-zero component; `negate` in the UI shows the
other one.

</details>

<details>
<summary><b>Q:</b> In this repo, what does <code>q1 * q2</code> mean?</summary>

**A:** Apply `q2` first, then `q1` (Hamilton convention, active rotations, the same as matrices:
`R1 R2 v`). That is why a preset "x +90°" is `multiply(axisQuat(x, 90°), state.q)`: a rotation about
the **world** axis applied after the current one. A test, "composition applies the right operand
first", pins it.

</details>

<details>
<summary><b>Q:</b> Intrinsic vs extrinsic Euler angles?</summary>

**A:** **Extrinsic:** each rotation is about the fixed world axes. **Intrinsic:** about the body's
axes, which move after each step. Intrinsic `ABC` with `(a, b, c)` equals extrinsic `CBA` with
`(c, b, a)`. In code: intrinsic composes `Ri(a)·Rj(b)·Rk(c)`, extrinsic `Rk(c)·Rj(b)·Ri(a)`
([`fromEuler`](../src/math/euler.ts#L62)), and `toEuler` handles intrinsic by reversing the axes.

</details>

<details>
<summary><b>Q:</b> Why are there 24 Euler conventions?</summary>

**A:** 12 axis sequences (6 Tait–Bryan like `XYZ` with all axes different, 6 proper Euler like
`ZYZ` with first = last) × 2 frames ([`SEQUENCES`](../src/math/euler.ts#L4)). ROS / URDF "rpy" is
extrinsic `XYZ` = intrinsic `ZYX` (aerospace yaw-pitch-roll); a test checks that equality.

</details>

<details>
<summary><b>Q:</b> What is gimbal lock, concretely?</summary>

**A:** When the middle angle hits ±90° (Tait–Bryan) or 0°/180° (proper), the first and third
rotation axes line up. One degree of freedom disappears: only their sum or difference is defined.
The screenshot shows it: (30°, 90°, 20°) comes back as (10°, 90°, 0°). It is a property of the
**parametrisation**, not of the rotation; the quaternion is perfectly fine there.

</details>

<details>
<summary><b>Q:</b> What does the code output exactly at the singularity?</summary>

**A:** It sets `degenerate = true`, puts 0 in the third angle and gives the whole determined
combination to the first ([`toEuler` L121–L130](../src/math/euler.ts#L121)). The UI warns within 2°
(`GIMBAL_WARN`), because near the lock tiny rotations swing angles 1 and 3 a lot.

</details>

<details>
<summary><b>Q:</b> Why use the Bernardes–Viollet method instead of the usual <code>asin</code> formulas?</summary>

**A:** The textbook route goes quaternion → matrix → `asin(m02)` and must clamp `asin`'s input to
[−1, 1]; near ±90° `asin` loses precision fast. This method computes the middle angle as
`2·atan2(hypot(c, d), hypot(a, b))` straight from the quaternion ([L115](../src/math/euler.ts#L115)),
which stays well-conditioned, and one routine covers all 24 conventions.

</details>

<details>
<summary><b>Q:</b> What makes a 3×3 matrix a rotation?</summary>

**A:** `RᵀR = I` (orthonormal columns) **and** `det R = +1`. With `det = −1` it is a reflection.
[`checkMatrix`](../src/math/matrix.ts#L49) tests both; a test feeds `diag(1, 1, −1)` and expects it
flagged. Columns are the body axes in world coordinates.

</details>

<details>
<summary><b>Q:</b> A hand-typed matrix is slightly off (rounded to 2 decimals). How does the app still get a rotation from it?</summary>

**A:** Bar-Itzhack (2000): build a symmetric 4×4 matrix K from the entries; the eigenvector with the
largest eigenvalue is the quaternion of the **nearest** rotation in the Frobenius sense
([`fromMatrix`](../src/math/matrix.ts#L63)). The eigenvector comes from cyclic Jacobi rotations
([`jacobiEigen`](../src/math/matrix.ts#L80)). The test rounds a matrix to 2 decimals and recovers
the rotation within 0.02 rad.

</details>

<details>
<summary><b>Q:</b> How is the angle between two rotations measured?</summary>

**A:** `2·acos(|q1 · q2|)` ([`angularDistance`](../src/math/quat.ts#L63)). The absolute value
handles the double cover (q and −q are distance 0), and the `min(1, …)` guards `acos` against
rounding just above 1.

</details>

<details>
<summary><b>Q:</b> Rotation vector vs axis-angle?</summary>

**A:** Same information: the rotation vector is `axis × angle` (SciPy `as_rotvec`, OpenCV
`Rodrigues`). Axis-angle keeps them separate. At angle 0 the axis is undefined, so the code returns
`[1, 0, 0]` and treats a zero vector as identity ([`axisangle.ts`](../src/math/axisangle.ts#L10)).
`toAxisAngle` flips to `w ≥ 0` to keep the angle in [0, π].

</details>

<details>
<summary><b>Q:</b> Spot the trap: you paste <code>[0, 0, 0.7071, 0.7071]</code>. Which rotation is it?</summary>

**A:** It depends on the order. Read as `x y z w` (ROS, SciPy, Eigen `coeffs()`), it is 90° about z.
Read as `w x y z` (Eigen's constructor, many papers), it is 180° about the axis (y + z)/√2.
[`parseQuaternion`](../src/math/state.ts#L62) only trusts labelled input (`x: … w: …`); bare
numbers use the order toggle. Order mix-ups are one of the most common rotation bugs.

</details>

<details>
<summary><b>Q:</b> LeetCode-style: which classic problems connect to this code?</summary>

**A:**

- **LC 48 Rotate Image**: a 90° rotation of a grid is the 2D rotation matrix applied to indices
  (transpose + reverse = a rotation as two reflections, so the determinant stays +1).
- **LC 50 Pow(x, n)**: fast exponentiation works for quaternions too; `qⁿ` by squaring is "apply
  this rotation n times" in O(log n) multiplies.
- **LC 593 Valid Square**: orthogonality and equal lengths, the same checks as `RᵀR = I`.

</details>

<details>
<summary><b>Q:</b> Robotics interview: "why store orientation as a quaternion, not Euler angles?"</summary>

**A:** No gimbal lock, 4 numbers instead of 9, cheap composition, easy renormalisation, and smooth
interpolation (slerp). Euler angles are for people: show them at the edges (UI, config files) and
always name the convention. That is the design of this app: the state is a quaternion
([`state.ts`](../src/math/state.ts)), everything else is derived.

</details>

## Try it yourself

1. **Slerp.** Add `slerp(a, b, t)` to `quat.ts` and animate the 3D view between two pasted
   rotations.
   <details><summary>Hint</summary>If <code>dot(a, b) &lt; 0</code>, negate <code>b</code> to take
   the short way. Fall back to normalised linear interpolation when the angle is tiny.</details>

2. **Euler round-trip fuzz test.** For random angles in every convention, check `toEuler(fromEuler(a))`
   gives the same **rotation** (angular distance ≈ 0), even when the angles differ.
   <details><summary>Hint</summary>Compare with <code>angularDistance</code>, not angle by angle:
   (30°, 90°, 20°) and (10°, 90°, 0°) are both right.</details>

3. **Shepperd's method.** Implement the classic matrix → quaternion (pick the largest of
   `w², x², y², z²` to avoid dividing by a small number) and compare with `fromMatrix` on exact and
   rounded matrices.
   <details><summary>Hint</summary>Shepperd is exact and fast for clean rotations; Bar-Itzhack is
   slower but projects noisy ones. The existing round-trip tests make a good harness.</details>

4. **Show the lost degree of freedom.** At gimbal lock, draw the two coinciding axes in the 3D view
   and let the user drag one slider to see angles 1 and 3 trade off.
   <details><summary>Hint</summary><code>toEuler</code> already returns <code>degenerate</code>;
   the axes are the columns of <code>toMatrix</code> for the partial rotations.</details>

5. **Angular velocity.** Given two quaternions `dt` seconds apart, compute the body angular velocity
   ω.
   <details><summary>Hint</summary><code>Δq = q1* · q2</code>; then
   <code>ω ≈ toRotationVector(Δq) / dt</code> (body frame).</details>

## Go deeper

- Ken Shoemake, "Animating Rotation with Quaternion Curves", SIGGRAPH 1985 (slerp).
- Evandro Bernardes and Stéphane Viollet, "Quaternion to Euler angles conversion: A direct, general
  and computationally efficient method", _PLoS ONE_ 17(11), 2022.
- Itzhack Y. Bar-Itzhack, "New Method for Extracting the Quaternion from a Rotation Matrix",
  _Journal of Guidance, Control, and Dynamics_ 23(6), 2000.
- Joan Solà, "Quaternion kinematics for the error-state Kalman filter", arXiv:1711.02508, 2017.
- James Diebel, "Representing Attitude: Euler Angles, Unit Quaternions, and Rotation Vectors",
  Stanford technical report, 2006.
- ROS REP 103, "Standard Units of Measure and Coordinate Conventions".
