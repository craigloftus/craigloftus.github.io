// Ridgelines: the land around Faceby drawn as hidden-line rows. Lines run
// west to east at a fixed spacing in northing; the surface between them is
// the ground colour, so the depth buffer hides every line behind a ridge.
// Used on the home and about pages, where the drawing is a fixed backdrop:
// scroll moves the camera, a drag orbits it, and frames are drawn only while
// something is changing. On the home page scroll turns the camera about one
// spot near Faceby, sends a pulse along the row through it to a pin, and
// turns the large heading into the name in the top bar.
import { mountTerrain, lightDir } from './terrain3d.js';

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);

const STYLE = `
uniform vec3 uGround, uLine, uWarm, uSun;
uniform float uSpacing, uHalf, uNear, uFar, uEdge, uInk;
uniform float uPinZ, uHead, uRun, uPulse, uTrace;

vec4 shade(Terrain t) {
  float z = t.world.z;
  float fw = max(fwidth(z), 1e-5);            // metres of northing per pixel
  float row = floor(z / uSpacing + 0.5);
  float d = abs(z - row * uSpacing);          // metres to the nearest row
  float gap = uSpacing / fw;                  // pixels between rows here

  // One row carries the pulse: a bright head at uHead (metres east of the
  // tile's west edge) with a tail fading behind it, to the west. Where the
  // head has already been, the row keeps a faint warm trace.
  bool marked = abs(z - uPinZ) < uSpacing * 0.5;
  float behind = uHead - t.world.x;           // metres the head is past this point
  float passed = marked ? smoothstep(-25.0, 0.0, behind) * step(behind, uRun) : 0.0;   // uRun: metres run so far
  float glow = passed * exp(-max(behind, 0.0) / 600.0) * uPulse;
  float trail = passed * uTrace;              // where the pulse has been, until the cards arrive
  float warm = max(glow, trail * 0.9);

  // Slopes that face the low north-western light carry a heavier, brighter line.
  float lit = clamp(dot(t.normal, uSun), 0.0, 1.0);
  float half_ = uHalf * (0.8 + 0.9 * lit) * (1.0 + 1.6 * glow + 0.45 * trail * (1.0 - glow));
  float line = 1.0 - smoothstep(half_ - 0.5, half_ + 0.5, d / fw);
  // Where rows crowd closer than a few pixels, use their average coverage
  // instead, so the far vale settles into an even tone and never shimmers.
  float crowd = mix(clamp(2.0 * half_ / gap, 0.0, 1.0), line, smoothstep(1.5, 4.0, gap));
  line = mix(crowd, line, warm);

  // Rows fade into the ground with distance and towards the edge of the data.
  float fade = 1.0 - smoothstep(uNear, uFar, t.dist);
  vec2 e = min(t.uv, 1.0 - t.uv);
  fade *= smoothstep(0.0, uEdge, min(e.x, e.y));

  // uInk is the overall line strength: it falls as the cards cover the drawing.
  float a = line * fade * mix((0.5 + 0.4 * lit) * uInk, 1.0, max(glow, trail * 0.5));
  return vec4(mix(uGround, mix(uLine, uWarm, warm), a), 1.0);
}`;

// ------------------------------------------------------------ the place
// 54.41949 N, 1.23543 W is OSGB E 449711, N 502942, on ground at 123 m,
// 236 m south-south-east of the middle of Faceby. Rows are 64 m apart from
// the tile's north edge (N 507246), so the nearest is row 67, at N 502958,
// 16 m north of the point. The pin sits on that row at the point's easting,
// and the pulse runs along the row to it from the west.
const TILE = { west: 445504, north: 507246 };
const SPACING = 64;
const PIN_ROW = Math.round((TILE.north - 502941.7) / SPACING);   // 67
const PIN = { E: 449711.1, N: TILE.north - PIN_ROW * SPACING };  // N 502958
const PULSE_FROM = 2500;   // metres west of the pin where the pulse starts, just out of frame

// ------------------------------------------------------------ the scenes
// A scene turns scroll progress (0 to 1) into a camera: an eye and a target
// in OSGB metres (E, N, height). The horizontal field is held, so a taller
// screen gains sky and foreground, not a different view. `tall` is used on
// portrait screens.
const lerp = (a, b, t) => a + (b - a) * t;
// A quadratic curve through three values or points: at t = 0, 0.5 and 1.
const through = (a, b, c, t) => (Array.isArray(a) ? a : [a]).map((_, i) => {
  const [x, y, z] = [a, b, c].map((v) => (Array.isArray(v) ? v[i] : v));
  const ctrl = 2 * y - (x + z) / 2;
  return (1 - t) * (1 - t) * x + 2 * (1 - t) * t * ctrl + t * t * z;
});

// Home: the camera turns about the pin and climbs. `az` is the compass
// bearing from the pin to the eye, `dist` the ground distance, `h` the eye's
// height and `look` the height above sea level it aims at over the pin. It
// starts low to the north-north-west, aiming above the pin so the land sits
// in the lower part of the screen under the heading; it ends higher, round to
// the north, looking down at the pin, so the land has risen to the top bar.
const orbit = (keys) => (t) => {
  const [az, dist, h, look] = ['az', 'dist', 'h', 'look'].map((k) => through(keys[0][k], keys[1][k], keys[2][k], t)[0]);
  const r = az * Math.PI / 180;
  return { eye: [PIN.E + Math.sin(r) * dist, PIN.N + Math.cos(r) * dist, h], target: [PIN.E, PIN.N, look] };
};
// About: a small move along a path of eye and target points.
const path = (keys) => (t) => ({
  eye: through(keys[0].eye, keys[1].eye, keys[2].eye, t),
  target: through(keys[0].target, keys[1].target, keys[2].target, t),
});

const SCENES = {
  home: {
    pin: true,
    wide: { hfov: 53.5, maxFov: 44, at: orbit([
      { az: 336, dist: 3600, h: 420, look: 210 },
      { az: 351, dist: 3300, h: 560, look: 190 },
      { az: 366, dist: 3000, h: 760, look: 150 },
    ]) },
    tall: { hfov: 36, maxFov: 70, at: orbit([
      { az: 336, dist: 3600, h: 420, look: -20 },
      { az: 351, dist: 3300, h: 560, look: -110 },
      { az: 366, dist: 3000, h: 760, look: -330 },
    ]) },
  },
  // Close to, across the fields north of Faceby, the village under the scarp.
  about: {
    wide: { hfov: 50, maxFov: 44, at: path([
      { eye: [449000, 505500, 300], target: [450800, 502500, 190] },
      { eye: [449200, 505600, 330], target: [450950, 502500, 190] },
      { eye: [449400, 505700, 370], target: [451100, 502500, 190] },
    ]) },
    tall: { hfov: 38, maxFov: 70, at: path([
      { eye: [449000, 505500, 300], target: [450800, 502500, -70] },
      { eye: [449200, 505600, 330], target: [450950, 502500, -70] },
      { eye: [449400, 505700, 370], target: [451100, 502500, -70] },
    ]) },
  },
};
const YAW = 16, PITCH_UP = 9, PITCH_DOWN = 1.2;   // drag limits, degrees
const CLEARANCE = 90;                             // metres the eye stays above the ground

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const ease = (t) => t * t * (3 - 2 * t);

const root = document.documentElement;
const still = matchMedia('(prefers-reduced-motion: reduce)');
const canvas = document.querySelector('.drawing-canvas');
const scene = canvas && SCENES[canvas.dataset.scene] ? canvas.dataset.scene : null;
const hero = document.querySelector('.hero');           // home only
const rising = document.querySelector('.things, .about-main'); // the content that comes up over the drawing

// ------------------------------------------------------------ scroll
// Everything scroll-linked is a pure function of scrollY, so it runs
// backwards exactly as it ran forwards. Native scrolling only; nothing here
// prevents or redirects it.
//   --t    home heading -> name in the top bar (read by the CSS)
//   p      progress along the camera path
//   pulse  how far the pulse has run along its row (1 = arrived at the pin)
//   ink    line strength: it falls as the cards come up over the drawing
const want = { p: 0, pulse: 0, ink: 1, yaw: 0, pitch: 0 };
const now = { p: 0, pulse: 0, ink: 1, yaw: 0, pitch: 0 };
let api = null, dragging = false, chase = () => {};

// For screenshots: ?y=1.5 shows the page as if scrolled one and a half screens
// down, without scrolling (headless Chrome always captures from the top).
const fake = parseFloat(new URLSearchParams(location.search).get('y'));
const poster = root.classList.contains('poster');

function onScroll() {
  const vh = window.innerHeight, y = fake ? fake * vh : window.scrollY;
  const moving = !still.matches && !poster;
  const top = rising ? rising.getBoundingClientRect().top + window.scrollY : vh;   // where the cards start, in the page
  // The lines dim as the cards cover them, with or without motion.
  // On a phone the cards fill the width and only slivers of drawing show beside them, so it recedes further.
  // On a very wide screen there is a lot of bright drawing either side of them, so more there too.
  const dim = window.innerWidth < 640 ? 0.78 : window.innerWidth > 1700 ? 0.6 : 0.45;
  // Home: from when the cards enter at the bottom. About: its card starts part-way up the
  // screen with the drawing clear above it, so the lines are at full strength until it rises.
  const from = hero ? top - vh : Math.max(0, top - 0.5 * vh), over = hero ? 0.85 * vh : 0.35 * vh;
  want.ink = poster ? 1 : 1 - dim * clamp((y - from) / over, 0, 1);
  // The bar's hairline: once the title has docked (home) or the page has moved (about).
  root.style.setProperty('--edge', (hero && moving ? clamp(y / (0.32 * vh), 0, 1) : clamp(y / 60, 0, 1)).toFixed(3));
  root.classList.toggle('is-morph', moving && !!hero);
  if (!moving) {
    // A still frame: the first view, with the pulse already arrived.
    root.style.removeProperty('--t');
    Object.assign(want, { p: 0, pulse: 1 });
    chase();
    return;
  }
  if (hero) root.style.setProperty('--t', clamp(y / (0.32 * vh), 0, 1).toFixed(4));
  // Home: the camera turns until the first cards are a quarter of the way up
  // the screen, so the two overlap. About: one small move over the whole page.
  const span = hero ? top - 0.75 * vh : document.documentElement.scrollHeight - vh;
  const p = span > 0 ? clamp(y / span, 0, 1) : 0;
  if (p !== want.p && !dragging) { want.yaw = 0; want.pitch = 0; }   // a drag eases back as scrolling resumes
  want.p = p;
  // The pulse sets off just after the page starts to move and reaches the
  // pin at about half a screen of scroll, before the cards come into view.
  want.pulse = clamp((y / vh - 0.04) / 0.5, 0, 1);
  chase();
}

// Line the top of the large heading up with the top of the nav links: work
// out how far the name has to move, at full size, for its first line to share
// the nav's baseline. Wide screens only; on phones the heading sits under the bar.
function alignTitle() {
  const title = document.querySelector('.site-title'), link = document.querySelector('.site-nav a');
  if (!title || !link || !hero) return;
  if (matchMedia('(max-width: 40rem)').matches) { root.style.removeProperty('--drop'); return; }
  const prev = title.style.transform; title.style.transform = 'none';
  const top = title.getBoundingClientRect().top;
  const capTop = (el) => {            // from the title's top edge down to el's baseline
    const probe = document.createElement('span');
    probe.style.cssText = 'display:inline-block;width:0;height:0;vertical-align:baseline';
    el.prepend(probe);
    const base = probe.getBoundingClientRect().top - top;
    probe.remove();
    return base;
  };
  const name = capTop(title.querySelector('.site-name')), nav = capTop(link);
  title.style.transform = prev;
  const s = 1 + parseFloat(getComputedStyle(root).getPropertyValue('--grow') || 0);
  root.style.setProperty('--drop', `${(nav - s * name).toFixed(2)}px`);
}

if (scene) {
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', () => { alignTitle(); onScroll(); }, { passive: true });
  still.addEventListener('change', onScroll);
  alignTitle();
  document.fonts?.ready.then(alignTitle);
  if (fake) for (const el of document.querySelectorAll('.site-main, .site-footer')) el.style.transform = `translateY(${-fake * window.innerHeight}px)`;
  draw(canvas, SCENES[scene]);
}

// ------------------------------------------------------------ the drawing
async function draw(canvas, sets) {
  const ground = rgb('#2a2130');
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const stage = canvas.closest('.drawing');
  // Lines are a constant width on screen; on a very wide window they get a
  // little heavier, in step with the type.
  const weight = () => (0.3 + 0.2 * dpr) * clamp(window.innerWidth / 1600, 1, 1.45);
  const pinX = PIN.E - TILE.west;   // metres east of the tile's west edge, as the shader counts
  let pin = null;
  if (sets.pin && !poster) {
    pin = document.createElement('span');
    pin.className = 'pin';
    pin.setAttribute('aria-hidden', 'true');
    stage.append(pin);
  }

  const camera = (aspect) => {
    const set = aspect < 1 ? sets.tall : sets.wide;
    // A little quicker off the mark than a plain ease, so the land starts to rise as the title leaves.
    const { eye: e, target } = set.at(0.5 * ease(now.p) + 0.5 * now.p * (2 - now.p));
    let eye = e;
    if (now.yaw || now.pitch) {
      // A drag orbits the eye about the target: yaw turns it, pitch lifts or lowers it.
      const v = [eye[0] - target[0], eye[1] - target[1], eye[2] - target[2]];
      const flat = Math.hypot(v[0], v[1]), len = Math.hypot(flat, v[2]);
      const az = Math.atan2(v[0], v[1]) + now.yaw * Math.PI / 180;
      const el = Math.atan2(v[2], flat) + now.pitch * Math.PI / 180;
      eye = [target[0] + Math.sin(az) * Math.cos(el) * len, target[1] + Math.cos(az) * Math.cos(el) * len, target[2] + Math.sin(el) * len];
    }
    if (api) eye[2] = Math.max(eye[2], api.heightAt(eye[0], eye[1]) + CLEARANCE);   // never underground
    return { eye, target, hfov: set.hfov, maxFov: set.maxFov };
  };

  // The pulse eases out as it nears the pin, hands over to it and dies away.
  const pulse = () => {
    const q = now.pulse, travel = 1 - (1 - q) * (1 - q);
    // 0 until the first row of cards is about 40% up the screen, then 1 soon after.
    // The pin and its trail leave as the cards close on the pin: 0 while the top of the
    // first row is well below it, 1 before the cards reach it, wherever it is on screen.
    let covered = 0;
    if (sets.pin && api && rising) {
      const at = api.project(PIN.E, PIN.N), vh = window.innerHeight;
      const gap = rising.getBoundingClientRect().top - (at ? at.y : vh / 2);
      covered = clamp(1 - (gap - 0.1 * vh) / (0.28 * vh), 0, 1);
    }
    return {
      uHead: sets.pin ? pinX - PULSE_FROM * (1 - travel) : -1e6,
      uRun: PULSE_FROM * travel,
      uPulse: sets.pin && !poster ? clamp((1 - q) / 0.12, 0, 1) * clamp(q / 0.05, 0, 1) : 0,
      uTrace: sets.pin && !poster ? 1 - covered : 0,   // the trail holds until the cards arrive, then goes with the pin
      uInk: now.ink,
      // The pin comes in as the pulse arrives and bows out as the cards come up,
      // so it is never left stranded between two of them.
      // The pin leaves glow first, then the core shrinks to nothing, still orange.
      pin: clamp((q - 0.86) / 0.14, 0, 1) * clamp((1 - covered) * 2.2, 0, 1),   // fades through the last of the shrink
      glow: 1 - clamp(covered * 2.5, 0, 1),
      core: 1 - clamp((covered - 0.4) / 0.6, 0, 1),
    };
  };

  Object.assign(now, want);   // start where the page already is (a reload part-way down)
  if (now.p > 0.01) stage.classList.add('is-instant');   // and then the poster is the wrong view: skip it
  const first = pulse();
  api = await mountTerrain(canvas, {
    heightmap: canvas.dataset.heightmap,
    camera,
    exaggeration: 2.2,
    grid: 640,
    clear: [...ground, 1],
    style: STYLE,
    uniforms: {
      uGround: ground,
      uLine: rgb('#efe6da'),
      uWarm: rgb('#f5a565'),
      // A low sun in the north-west, as on a summer evening, so the scarp is lit.
      uSun: lightDir(305, 14),
      uSpacing: SPACING,
      uHalf: weight(),                 // half the line width, in device pixels
      uNear: 4500, uFar: 9500,         // rows fade out between these distances (m)
      uEdge: 0.1,                      // and over this fraction of the tile at its edges
      uPinZ: PIN_ROW * SPACING,
      uHead: first.uHead, uRun: first.uRun, uPulse: first.uPulse, uTrace: first.uTrace, uInk: first.uInk,
    },
    onRender: (api) => {
      // Once there is a frame the poster has done its job: hide it, so it can
      // never show through from a different camera.
      stage.classList.add('is-drawn');
      if (!pin) return;
      const at = api.project(PIN.E, PIN.N);
      const u = pulse();
      pin.style.opacity = at ? u.pin.toFixed(3) : 0;
      pin.style.setProperty('--glow', u.glow.toFixed(3));
      pin.style.setProperty('--core', u.core.toFixed(3));
      if (at) pin.style.transform = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px)`;
    },
  }).catch((err) => { console.error(err); return null; });
  if (!api) return;   // no WebGL2: the poster stays
  root.classList.add('is-live');

  // A damped follow that runs only while something is catching up.
  const STEP = { p: 0.0004, pulse: 0.001, ink: 0.002, yaw: 0.02, pitch: 0.02 };
  let running = false, last = 0;
  const settle = (ts) => {
    const k = still.matches ? 1 : 1 - Math.exp(-Math.min(ts - last, 64) / 130);
    last = ts;
    let far = false;
    for (const key in STEP) {
      const d = want[key] - now[key];
      if (Math.abs(d) > STEP[key]) { now[key] += d * k; far = true; } else now[key] = want[key];
    }
    const u = pulse();
    for (const name of ['uHead', 'uRun', 'uPulse', 'uTrace', 'uInk']) api.set(name, u[name]);   // each set queues one redraw
    if (far) requestAnimationFrame(settle); else running = false;
  };
  window.addEventListener('resize', () => api.set('uHalf', weight()), { passive: true });
  chase = () => { if (!running) { running = true; last = performance.now(); requestAnimationFrame(settle); } };
  chase();

  // Drag: an orbit on top of wherever scroll has put the camera. It starts
  // only on the drawing itself, never on a card, a link or the bars. With
  // touch-action: pan-y a vertical swipe still scrolls; a sideways drag orbits.
  let px = 0, py = 0;
  window.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || e.target.closest('a, button, .card, .label, .topbar, .site-footer')) return;
    dragging = true; px = e.clientX; py = e.clientY;
    root.classList.add('is-dragging');
  });
  window.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    want.yaw = clamp(want.yaw - (e.clientX - px) * 0.08, -YAW, YAW);
    want.pitch = clamp(want.pitch + (e.clientY - py) * 0.05, -PITCH_DOWN, PITCH_UP);
    px = e.clientX; py = e.clientY;
    chase();
  });
  const drop = () => { dragging = false; root.classList.remove('is-dragging'); };
  window.addEventListener('pointerup', drop);
  window.addEventListener('pointercancel', drop);
}
