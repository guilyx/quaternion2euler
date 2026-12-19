import * as THREE from 'three';
import { axisQuat, multiply, normalize, type Quat } from '../math/quat';

export interface Viewport {
  setQuaternion(q: Quat): void;
  refreshTheme(): void;
}

function css(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || '#888';
}

/** A text label that always faces the camera. */
function label(text: string): THREE.Sprite {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.font = "500 40px 'JetBrains Mono', ui-monospace, monospace";
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff';
  ctx.fillText(text, 32, 34);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }),
  );
  s.scale.set(0.26, 0.26, 1);
  return s;
}

function arrow(dir: THREE.Vector3, length: number, radius: number, material: THREE.Material) {
  const g = new THREE.Group();
  const shaftLen = length - radius * 5;
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, shaftLen, 16), material);
  shaft.position.y = shaftLen / 2;
  const head = new THREE.Mesh(new THREE.ConeGeometry(radius * 2.6, radius * 5, 20), material);
  head.position.y = shaftLen + radius * 2.5;
  g.add(shaft, head);
  g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
  return g;
}

/**
 * three.js view of the body frame. z is up and the scene is right-handed, so the
 * quaternion goes in unchanged. Dragging uses an arcball in camera space.
 */
export function createViewport(
  canvas: HTMLCanvasElement,
  onUserRotate: (q: Quat) => void,
): Viewport {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
  camera.up.set(0, 0, 1);
  camera.position.set(3.1, -4.6, 2.5);
  camera.lookAt(0, 0, 0);

  scene.add(new THREE.HemisphereLight(0xffffff, 0x404050, 1.6));
  const key = new THREE.DirectionalLight(0xffffff, 1.6);
  key.position.set(3, 2, 6);
  scene.add(key);

  // ---- world reference: faint axes + a ring on the floor
  const world = new THREE.Group();
  const worldLine = new THREE.LineBasicMaterial({ transparent: true, opacity: 0.55 });
  const worldAxes = [
    [1.55, 0, 0],
    [0, 1.55, 0],
    [0, 0, 1.55],
  ].map((p) => {
    const geo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(),
      new THREE.Vector3(...p),
    ]);
    return new THREE.Line(geo, worldLine);
  });
  world.add(...worldAxes);
  const ringMat = new THREE.LineBasicMaterial({ transparent: true, opacity: 0.5 });
  for (const r of [0.8, 1.6]) {
    const pts = Array.from({ length: 129 }, (_, i) => {
      const a = (i / 128) * Math.PI * 2;
      return new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, -1.05);
    });
    world.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), ringMat));
  }
  scene.add(world);

  // ---- body: a flat plate with a nose on +x, plus its own axes
  const body = new THREE.Group();
  const plateMat = new THREE.MeshStandardMaterial({
    roughness: 0.65,
    metalness: 0.05,
    transparent: true,
    opacity: 0.92,
  });
  const plateGeo = new THREE.BoxGeometry(1.15, 0.72, 0.16);
  const plate = new THREE.Mesh(plateGeo, plateMat);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.36, 4), plateMat);
  nose.rotation.z = -Math.PI / 2;
  nose.rotation.x = Math.PI / 4;
  nose.position.x = 0.75;
  nose.scale.set(1, 1, 0.45);
  const edgeMat = new THREE.LineBasicMaterial({ transparent: true, opacity: 0.85 });
  const edges = new THREE.LineSegments(new THREE.EdgesGeometry(plateGeo), edgeMat);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.04, 0.24), plateMat);
  fin.position.set(-0.42, 0, 0.2);
  body.add(plate, edges, nose, fin);

  const axisMats = [0, 1, 2].map(() => new THREE.MeshStandardMaterial({ roughness: 0.4 }));
  const dirs = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)];
  const labels = ['x', 'y', 'z'].map(label);
  dirs.forEach((d, i) => {
    body.add(arrow(d, 1.35, 0.022, axisMats[i]));
    labels[i].position.copy(d.clone().multiplyScalar(1.55));
    body.add(labels[i]);
  });
  scene.add(body);

  let frame = 0;
  const render = () => {
    frame = 0;
    renderer.render(scene, camera);
  };
  const schedule = () => {
    if (!frame) frame = requestAnimationFrame(render);
  };

  function refreshTheme() {
    const [cx, cy, cz] = ['--ax-x', '--ax-y', '--ax-z'].map(css);
    [cx, cy, cz].forEach((c, i) => {
      axisMats[i].color.set(c);
      (labels[i].material as THREE.SpriteMaterial).color.set(c);
    });
    const light =
      document.documentElement.style.colorScheme === 'light' ||
      getComputedStyle(document.documentElement).colorScheme === 'light';
    plateMat.color.set(light ? '#d9dce6' : '#3a3f52');
    edgeMat.color.set(css('--color-accent'));
    worldLine.color.set(css('--color-faint'));
    ringMat.color.set(css('--color-line'));
    schedule();
  }

  function resize() {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // keep the whole body in view on narrow screens
    camera.fov = w / h < 1 ? 32 / Math.max(0.62, w / h) : 32;
    camera.updateProjectionMatrix();
    schedule();
  }
  new ResizeObserver(resize).observe(canvas);

  let current: Quat = { w: 1, x: 0, y: 0, z: 0 };
  function setQuaternion(q: Quat) {
    current = normalize(q);
    body.quaternion.set(current.x, current.y, current.z, current.w);
    schedule();
  }

  // ---- arcball drag
  const toSphere = (clientX: number, clientY: number) => {
    const r = canvas.getBoundingClientRect();
    const s = Math.min(r.width, r.height) * 0.5;
    const x = (clientX - (r.left + r.width / 2)) / s;
    const y = -(clientY - (r.top + r.height / 2)) / s;
    const d2 = x * x + y * y;
    // Bell's trackball: sphere in the middle, hyperbola outside, so it never jumps
    const z = d2 <= 0.5 ? Math.sqrt(1 - d2) : 0.5 / Math.sqrt(d2);
    return new THREE.Vector3(x, y, z).normalize().applyQuaternion(camera.quaternion);
  };
  let last: THREE.Vector3 | null = null;
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    last = toSphere(e.clientX, e.clientY);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!last) return;
    const next = toSphere(e.clientX, e.clientY);
    const d = new THREE.Quaternion().setFromUnitVectors(last, next);
    // 1.6× gain feels closer to "grabbing" the object
    const axis = new THREE.Vector3(d.x, d.y, d.z);
    const len = axis.length();
    if (len > 1e-9) {
      const angle = 2 * Math.atan2(len, d.w) * 1.6;
      axis.divideScalar(len);
      const s = Math.sin(angle / 2);
      const delta: Quat = { w: Math.cos(angle / 2), x: axis.x * s, y: axis.y * s, z: axis.z * s };
      setQuaternion(multiply(delta, current));
      onUserRotate(current);
    }
    last = next;
  });
  const end = () => {
    last = null;
  };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);

  // ---- keyboard: world-axis nudges
  canvas.addEventListener('keydown', (e) => {
    const step = ((e.shiftKey ? 1 : 5) * Math.PI) / 180;
    const map: Record<string, [0 | 1 | 2, number]> = {
      ArrowLeft: [2, step],
      ArrowRight: [2, -step],
      ArrowUp: [1, -step],
      ArrowDown: [1, step],
      PageUp: [0, step],
      PageDown: [0, -step],
    };
    const m = map[e.key];
    if (!m) return;
    e.preventDefault();
    setQuaternion(multiply(axisQuat(m[0], m[1]), current));
    onUserRotate(current);
  });

  refreshTheme();
  resize();
  return { setQuaternion, refreshTheme };
}
