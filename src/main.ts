import './style.css';
import { fromAxisAngle, toAxisAngle, toRotationVector } from './math/axisangle';
import {
  conventionHint,
  fromEuler,
  gimbalMargin,
  isProper,
  singularities,
  toEuler,
  type Sequence,
} from './math/euler';
import { EXPORT_FORMATS, exportAs, fmt, type ExportFormat } from './math/export';
import { checkMatrix, fromMatrix, toMatrix, type Mat3 } from './math/matrix';
import {
  axisQuat,
  canonical,
  multiply,
  negate,
  norm,
  normalize,
  type Quat,
  type Vec3,
} from './math/quat';
import { decodeState, encodeState, parseQuaternion, type AppState } from './math/state';
import { createViewport } from './ui/viewport';

type Source = 'quat' | 'euler' | 'matrix' | 'axis' | 'view' | null;

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const DEG = 180 / Math.PI;
/** Warn when the middle angle is this close (rad) to a singularity. */
const GIMBAL_WARN = 2 / DEG;

const state: AppState = decodeState(location.hash);
/** The raw quaternion as typed, so a non-unit input is not silently rewritten. */
let rawQuat: Quat = { ...state.q };
let exportFormat: ExportFormat = 'json';

// ---------------------------------------------------------------- helpers

function numberInput(id: string, label: string, step = 'any'): HTMLInputElement {
  const input = document.createElement('input');
  input.type = 'number';
  input.inputMode = 'decimal';
  input.step = step;
  input.id = id;
  input.setAttribute('aria-label', label);
  input.autocomplete = 'off';
  return input;
}

function fieldWrap(input: HTMLInputElement, tag: string, cls = ''): HTMLLabelElement {
  const l = document.createElement('label');
  l.className = 'field';
  const s = document.createElement('span');
  s.textContent = tag;
  if (cls) s.className = cls;
  s.setAttribute('aria-hidden', 'true');
  l.append(s, input);
  return l;
}

function readNumbers(inputs: HTMLInputElement[]): number[] | null {
  let ok = true;
  const values = inputs.map((i) => {
    const v = i.value.trim() === '' ? NaN : Number(i.value);
    const bad = !Number.isFinite(v);
    i.setAttribute('aria-invalid', String(bad));
    if (bad) ok = false;
    return v;
  });
  return ok ? values : null;
}

function setValue(input: HTMLInputElement, v: number, digits: number) {
  input.value = fmt(v, digits);
  input.setAttribute('aria-invalid', 'false');
}

const unitValue = (rad: number) => (state.unit === 'deg' ? rad * DEG : rad);
const fromUnit = (v: number) => (state.unit === 'deg' ? v / DEG : v);
const angleDigits = () => (state.unit === 'deg' ? 4 : 6);

function setRadios(attr: string, value: string) {
  document.querySelectorAll<HTMLButtonElement>(`[data-${attr}]`).forEach((b) => {
    b.setAttribute('aria-checked', String(b.dataset[attr] === value));
    b.tabIndex = b.dataset[attr] === value ? 0 : -1;
  });
}

/** Arrow-key navigation inside a radiogroup, as the ARIA pattern expects. */
function wireRadioGroup(attr: string, onPick: (v: string) => void) {
  const buttons = [...document.querySelectorAll<HTMLButtonElement>(`[data-${attr}]`)];
  buttons.forEach((b, i) => {
    b.addEventListener('click', () => onPick(b.dataset[attr]!));
    b.addEventListener('keydown', (e) => {
      const dir =
        e.key === 'ArrowRight' || e.key === 'ArrowDown'
          ? 1
          : e.key === 'ArrowLeft' || e.key === 'ArrowUp'
            ? -1
            : 0;
      if (!dir) return;
      e.preventDefault();
      const next = buttons[(i + dir + buttons.length) % buttons.length];
      next.focus();
      onPick(next.dataset[attr]!);
    });
  });
}

// ---------------------------------------------------------------- quaternion

const qFields = $('q-fields');
const qInputs: Record<'w' | 'x' | 'y' | 'z', HTMLInputElement> = {
  w: numberInput('q-w', 'quaternion w (scalar)'),
  x: numberInput('q-x', 'quaternion x'),
  y: numberInput('q-y', 'quaternion y'),
  z: numberInput('q-z', 'quaternion z'),
};
function layoutQuatFields() {
  const order =
    state.order === 'wxyz' ? (['w', 'x', 'y', 'z'] as const) : (['x', 'y', 'z', 'w'] as const);
  qFields.replaceChildren(...order.map((k) => fieldWrap(qInputs[k], k, k === 'w' ? '' : k)));
}
for (const input of Object.values(qInputs)) {
  input.addEventListener('input', () => {
    const v = readNumbers([qInputs.w, qInputs.x, qInputs.y, qInputs.z]);
    if (!v) return;
    rawQuat = { w: v[0], x: v[1], y: v[2], z: v[3] };
    if (norm(rawQuat) < 1e-12) {
      $('q-norm').textContent = '|q| = 0 · not a rotation';
      return;
    }
    update(normalize(rawQuat), 'quat');
  });
  input.addEventListener('change', () => renderQuatMeta());
}

function renderQuat() {
  rawQuat = { ...state.q };
  setValue(qInputs.w, state.q.w, 6);
  setValue(qInputs.x, state.q.x, 6);
  setValue(qInputs.y, state.q.y, 6);
  setValue(qInputs.z, state.q.z, 6);
  renderQuatMeta();
}
function renderQuatMeta() {
  const n = norm(rawQuat);
  const unit = Math.abs(n - 1) < 1e-6;
  $('q-norm').textContent = unit ? `|q| = 1 · unit` : `|q| = ${fmt(n, 6)} · used normalised`;
  $('q-normalize').hidden = unit;
}
$('q-normalize').addEventListener('click', () => update(state.q, null));
$('q-negate').addEventListener('click', () => {
  // Same rotation, other sign. Show it as typed rather than re-canonicalising.
  state.q = negate(state.q);
  render(null);
});

const paste = $<HTMLInputElement>('q-paste');
paste.addEventListener('input', () => {
  const note = $('q-paste-note');
  const text = paste.value.trim();
  if (!text) {
    note.textContent = '';
    return;
  }
  const q = parseQuaternion(text, state.order);
  if (!q || norm(q) < 1e-12) {
    note.textContent = 'Need four numbers, e.g. [0, 0, 0.7071, 0.7071] or x: … y: … z: … w: …';
    return;
  }
  note.textContent = /[wxyz]\s*[:=]/i.test(text)
    ? 'Read by label.'
    : `Read as ${state.order === 'xyzw' ? 'x, y, z, w' : 'w, x, y, z'} (switch the order above if that's wrong).`;
  update(normalize(q), null);
});

wireRadioGroup('order', (v) => {
  state.order = v as AppState['order'];
  setRadios('order', v);
  layoutQuatFields();
  if (paste.value.trim()) paste.dispatchEvent(new Event('input'));
  saveHash();
});

// ---------------------------------------------------------------- euler

const eFields = $('e-fields');
const eNumbers = [0, 1, 2].map((i) => numberInput(`e-${i}`, `angle ${i + 1}`));
const eSliders = [0, 1, 2].map((i) => {
  const s = document.createElement('input');
  s.type = 'range';
  s.id = `e-${i}-slider`;
  s.step = 'any';
  return s;
});
const eLabels = [0, 1, 2].map((i) => {
  const l = document.createElement('label');
  l.htmlFor = `e-${i}`;
  return l;
});
eFields.replaceChildren(
  ...[0, 1, 2].map((i) => {
    const row = document.createElement('div');
    row.className = 'angle-row';
    row.append(eLabels[i], eNumbers[i], eSliders[i]);
    return row;
  }),
);

function angleName(seq: Sequence, axis: string): string {
  if (isProper(seq)) return '';
  return { X: 'roll', Y: 'pitch', Z: 'yaw' }[axis] ?? '';
}

function layoutEuler() {
  const seq = state.sequence;
  const greek = ['α', 'β', 'γ'];
  for (let i = 0; i < 3; i++) {
    const axis = seq[i];
    const name = angleName(seq, axis) || greek[i];
    eLabels[i].innerHTML = '';
    const b = document.createElement('b');
    b.className = axis.toLowerCase();
    b.textContent = `${i + 1} · ${state.frame === 'intrinsic' ? axis.toLowerCase() + '′' : axis}`;
    eLabels[i].append(b, document.createTextNode(name));
    eNumbers[i].setAttribute(
      'aria-label',
      `${name}, rotation ${i + 1} about ${axis}, in ${state.unit === 'deg' ? 'degrees' : 'radians'}`,
    );
    eSliders[i].setAttribute('aria-label', `${name} slider`);
    const lim = state.unit === 'deg' ? 180 : Math.PI;
    const [lo, hi] = i === 1 ? (isProper(seq) ? [0, lim] : [-lim / 2, lim / 2]) : [-lim, lim];
    eSliders[i].min = String(lo);
    eSliders[i].max = String(hi);
  }
  $('e-hint').textContent = conventionHint({ sequence: seq, frame: state.frame }) ?? '';
  ($('e-seq') as HTMLSelectElement).value = seq;
  setRadios('frame', state.frame);
  setRadios('unit', state.unit);
}

function readEuler(): Vec3 | null {
  const v = readNumbers(eNumbers);
  return v ? (v.map(fromUnit) as Vec3) : null;
}
eNumbers.forEach((input, i) => {
  input.addEventListener('input', () => {
    const a = readEuler();
    if (!a) return;
    eSliders[i].value = input.value;
    update(fromEuler(a, state), 'euler', a);
  });
  input.addEventListener('change', () => render(null));
});
eSliders.forEach((slider, i) => {
  slider.addEventListener('input', () => {
    eNumbers[i].value = fmt(Number(slider.value), angleDigits());
    const a = readEuler();
    if (a) update(fromEuler(a, state), 'euler', a);
  });
});

/** Euler angles currently shown, kept when the user is typing in them. */
let shownEuler: Vec3 = [0, 0, 0];

function renderEuler(angles?: Vec3) {
  const r = toEuler(state.q, state);
  const a = angles ?? r.angles;
  shownEuler = a;
  a.forEach((v, i) => {
    setValue(eNumbers[i], unitValue(v), angleDigits());
    eSliders[i].value = String(unitValue(v));
  });
}

function renderGimbal() {
  const middle = shownEuler[1];
  const margin = gimbalMargin(state.sequence, middle);
  const warn = $('e-warn');
  const badge = $('gimbal-badge');
  if (margin < GIMBAL_WARN) {
    const sing = singularities(state.sequence).reduce((a, b) =>
      Math.abs(middle - a) < Math.abs(middle - b) ? a : b,
    );
    const at = state.unit === 'deg' ? `${fmt(sing * DEG, 0)}°` : `${fmt(sing, 4)} rad`;
    const [first, , third] = state.sequence;
    warn.hidden = false;
    warn.textContent =
      margin < 1e-9
        ? `Gimbal lock: with the middle angle at ${at}, rotations ${first} and ${third} turn about the same axis, so only their combination is defined. The third angle is set to 0 and the first carries it.`
        : `Near gimbal lock (${fmt(margin * DEG, 3)}° from ${at}). The first and third angles become ill-conditioned: tiny rotations swing them a lot.`;
    badge.hidden = false;
    badge.textContent = margin < 1e-9 ? 'gimbal lock' : 'near gimbal lock';
  } else {
    warn.hidden = true;
    badge.hidden = true;
  }
}

$('e-seq').addEventListener('change', (e) => {
  state.sequence = (e.target as HTMLSelectElement).value as Sequence;
  layoutEuler();
  render(null);
});
wireRadioGroup('frame', (v) => {
  state.frame = v as AppState['frame'];
  layoutEuler();
  render(null);
});
wireRadioGroup('unit', (v) => {
  state.unit = v as AppState['unit'];
  layoutEuler();
  render(null);
});

// ---------------------------------------------------------------- matrix

const mInputs = Array.from({ length: 9 }, (_, i) => {
  const r = Math.floor(i / 3);
  const c = i % 3;
  const input = numberInput(`m-${r}${c}`, `row ${r + 1}, column ${c + 1}`);
  input.className = `col-${'xyz'[c]}`;
  return input;
});
$('m-fields').replaceChildren(...mInputs);
mInputs.forEach((input) =>
  input.addEventListener('input', () => {
    const v = readNumbers(mInputs);
    if (!v) return;
    const m = v as Mat3;
    const check = checkMatrix(m, 1e-4);
    const status = $('m-status');
    if (Math.abs(check.det) < 1e-9) {
      status.textContent = 'det = 0 · singular, not a rotation';
      return;
    }
    status.textContent = check.isRotation
      ? `det = ${fmt(check.det, 6)} · orthonormal`
      : check.det < 0
        ? `det = ${fmt(check.det, 4)} · a reflection; using the nearest rotation`
        : `det = ${fmt(check.det, 4)} · off by ${fmt(check.orthoError, 4)}; using the nearest rotation`;
    update(fromMatrix(m), 'matrix');
  }),
);
mInputs.forEach((i) => i.addEventListener('change', () => render(null)));

function renderMatrix() {
  toMatrix(state.q).forEach((v, i) => setValue(mInputs[i], v, 6));
  $('m-status').textContent = 'det = 1 · orthonormal';
}

// ---------------------------------------------------------------- axis-angle

const aInputs = (['x', 'y', 'z'] as const).map((k) => numberInput(`a-${k}`, `axis ${k}`));
$('a-axis').replaceChildren(...aInputs.map((input, i) => fieldWrap(input, 'xyz'[i], 'xyz'[i])));
const aAngle = numberInput('a-angle-n', 'rotation angle');
const aSlider = document.createElement('input');
aSlider.type = 'range';
aSlider.step = 'any';
aSlider.min = '0';
aSlider.setAttribute('aria-label', 'rotation angle slider');
const aLabel = document.createElement('label');
aLabel.htmlFor = 'a-angle-n';
aLabel.innerHTML = '<b>angle</b>about axis';
const aRow = document.createElement('div');
aRow.className = 'angle-row';
aRow.append(aLabel, aAngle, aSlider);
$('a-angle').replaceChildren(aRow);

function readAxisAngle(): Quat | null {
  const v = readNumbers([...aInputs, aAngle]);
  if (!v) return null;
  return fromAxisAngle([v[0], v[1], v[2]], fromUnit(v[3]));
}
[...aInputs, aAngle].forEach((input) => {
  input.addEventListener('input', () => {
    if (input === aAngle) aSlider.value = aAngle.value;
    const q = readAxisAngle();
    if (q) update(q, 'axis');
  });
  input.addEventListener('change', () => render(null));
});
aSlider.addEventListener('input', () => {
  aAngle.value = fmt(Number(aSlider.value), angleDigits());
  const q = readAxisAngle();
  if (q) update(q, 'axis');
});

function renderAxis() {
  const { axis, angle } = toAxisAngle(state.q);
  axis.forEach((v, i) => setValue(aInputs[i], v, 6));
  setValue(aAngle, unitValue(angle), angleDigits());
  aSlider.max = String(state.unit === 'deg' ? 180 : Math.PI);
  aSlider.value = String(unitValue(angle));
  aAngle.setAttribute(
    'aria-label',
    `rotation angle in ${state.unit === 'deg' ? 'degrees' : 'radians'}`,
  );
}
function renderRotvec() {
  $('a-rotvec').textContent = `rotation vector (rad) = [${toRotationVector(state.q)
    .map((v) => fmt(v, 6))
    .join(', ')}]`;
}

// ---------------------------------------------------------------- export

const tabs = $('x-tabs');
tabs.replaceChildren(
  ...EXPORT_FORMATS.map(({ id, label }) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.role = 'tab';
    b.id = `tab-${id}`;
    b.textContent = label;
    b.addEventListener('click', () => {
      exportFormat = id;
      renderExport();
    });
    b.addEventListener('keydown', (e) => {
      const i = EXPORT_FORMATS.findIndex((f) => f.id === id);
      const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (!d) return;
      const next = EXPORT_FORMATS[(i + d + EXPORT_FORMATS.length) % EXPORT_FORMATS.length];
      exportFormat = next.id;
      renderExport();
      $(`tab-${next.id}`).focus();
    });
    return b;
  }),
);
function renderExport() {
  tabs.querySelectorAll<HTMLButtonElement>('button').forEach((b) => {
    const on = b.id === `tab-${exportFormat}`;
    b.setAttribute('aria-selected', String(on));
    b.tabIndex = on ? 0 : -1;
  });
  $('x-code').setAttribute('aria-labelledby', `tab-${exportFormat}`);
  $('x-code').textContent = exportAs(exportFormat, state.q, state, state.unit);
}

async function copy(text: string, button: HTMLElement, done = 'Copied') {
  const span = button.querySelector('span') ?? button;
  const before = span.textContent;
  try {
    await navigator.clipboard.writeText(text);
    span.textContent = done;
  } catch {
    span.textContent = 'Copy failed';
  }
  setTimeout(() => (span.textContent = before), 1400);
}
$('x-copy').addEventListener('click', (e) =>
  copy($('x-code').textContent ?? '', e.currentTarget as HTMLElement),
);
$('share').addEventListener('click', (e) => {
  saveHash();
  copy(location.href, e.currentTarget as HTMLElement, 'Link copied');
});

// ---------------------------------------------------------------- presets

document.querySelectorAll<HTMLButtonElement>('[data-preset]').forEach((b) =>
  b.addEventListener('click', () => {
    const p = b.dataset.preset;
    if (p === 'identity') return update({ w: 1, x: 0, y: 0, z: 0 }, null);
    if (p === 'lock') {
      // middle angle exactly on the singularity for the current convention
      const mid = isProper(state.sequence) ? 0 : Math.PI / 2;
      return update(fromEuler([Math.PI / 6, mid, Math.PI / 9], state), null);
    }
    const axis = ({ x: 0, y: 1, z: 2 } as const)[p as 'x' | 'y' | 'z'];
    update(multiply(axisQuat(axis, Math.PI / 2), state.q), null);
  }),
);

// ---------------------------------------------------------------- theme

function currentTheme(): 'light' | 'dark' {
  const set = document.documentElement.dataset.theme;
  if (set === 'light' || set === 'dark') return set;
  return matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
}
function labelTheme() {
  $('theme').setAttribute(
    'aria-label',
    currentTheme() === 'dark' ? 'Switch to light theme' : 'Switch to dark theme',
  );
}
$('theme').addEventListener('click', () => {
  const next = currentTheme() === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  try {
    localStorage.setItem('q2e-theme', next);
  } catch {
    /* storage may be blocked; the toggle still works for this visit */
  }
  labelTheme();
  view.refreshTheme();
});
matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => {
  labelTheme();
  view.refreshTheme();
});

// ---------------------------------------------------------------- core loop

let hashTimer = 0;
function saveHash() {
  clearTimeout(hashTimer);
  hashTimer = window.setTimeout(() => {
    history.replaceState(null, '', encodeState({ ...state, q: canonical(state.q) }));
  }, 150);
}

/** Set the rotation from one representation and refresh every other one. */
function update(q: Quat, source: Source, eulerAsTyped?: Vec3) {
  state.q = normalize(q);
  render(source, eulerAsTyped);
}

function render(source: Source, eulerAsTyped?: Vec3) {
  if (source !== 'quat') renderQuat();
  else renderQuatMeta();
  if (source !== 'euler') renderEuler();
  else shownEuler = eulerAsTyped ?? shownEuler;
  if (source !== 'matrix') renderMatrix();
  if (source !== 'axis') renderAxis();
  renderRotvec();
  renderGimbal();
  renderExport();
  if (source !== 'view') view.setQuaternion(state.q);
  saveHash();
}

const view = createViewport($<HTMLCanvasElement>('view'), (q) => update(q, 'view'));

window.addEventListener('hashchange', () => {
  const next = decodeState(location.hash);
  Object.assign(state, next);
  setRadios('order', state.order);
  layoutQuatFields();
  layoutEuler();
  render(null);
});

setRadios('order', state.order);
layoutQuatFields();
layoutEuler();
labelTheme();
render(null);
