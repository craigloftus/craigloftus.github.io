// terrain3d.js: a small, dependency-free WebGL2 renderer for the Faceby
// LIDAR heightmap (assets/terrain/faceby-16m.{webp,json}, built by
// scripts/terrain/terrain.py). One mesh, one camera, one draw call per pass,
// and it only draws when something changes: on load, on resize, and when a
// uniform is set. There is no animation loop unless the caller makes one.
//
// Styles are GLSL. A style supplies a `shade` function that receives what the
// renderer knows about the fragment and returns a colour:
//
//   struct Terrain {
//     vec3  world;   // metres: x east, y up (exaggerated), z south, from the NW corner
//     vec2  uv;      // 0..1 across the heightmap, (0,0) = north-west
//     float elev;    // true elevation in metres above sea level
//     vec3  normal;  // world-space unit normal (accounts for exaggeration)
//     float dist;    // metres from the camera
//     bool  wall;    // true on the diorama walls (skirt), false on the surface
//   };
//   vec4 shade(Terrain t) { ... }        // colour, straight (not premultiplied) alpha
//
// Declare any uniforms the style needs at the top of its GLSL
// (`uniform vec3 uSun;`) and set them with api.set('uSun', [x, y, z]).
// Helpers available to styles: heightAt(uv), normalAt(uv), hash(vec2),
// uTexel (one heightmap pixel in uv), uExag, uEye (world), uSize (world metres).
//
// Modes:
//   'surface'  shaded triangle mesh (most styles)
//   'points'   one point per grid vertex, jittered so it never reads as a grid;
//              in the fragment, gl_PointCoord is available for round dots.
//              With occlude: true the surface is written to depth first so
//              points behind a ridge are hidden.
//
// Usage:
//   import { mountTerrain } from './terrain3d.js';
//   const api = await mountTerrain(canvas, {
//     heightmap: '/terrain/faceby-16m.json',   // or the JSON's contents, inline
//     camera: (aspect) => ({ eye: [E, N, metres], target: [E, N, metres], fov: 30 }),
//       // optional: up (world vector, default sky; [0,0,-1] = north-up), hfov, maxFov.
//       // A camera straight above its target works: it falls back to north-up.
//     exaggeration: 1.6, grid: 512, mode: 'surface', skirt: false,
//     style: GLSL, uniforms: { uSun: [..] }, clear: [r, g, b, a],
//     onRender: (api) => { ...reposition HTML labels with api.project(E, N, h) },
//   });
//
// Returns null (and leaves the canvas untouched) when WebGL2 is unavailable,
// so the page should have a plain ground behind the canvas. Adds the class
// `is-ready` to the canvas after the first frame so CSS can fade it in.

const SURFACE_VS = `#version 300 es
precision highp float;
precision highp sampler2D;
in vec2 aUV;
in vec3 aWallN;     // zero on the surface; outward normal on a skirt wall
in float aBottom;   // 1 for the bottom edge of a skirt wall
uniform sampler2D uHeight;
uniform vec2 uSize, uTexel, uRes;
uniform float uExag, uBase, uPointSize, uJitter;
uniform mat4 uViewProj;
uniform vec3 uEye;
out vec3 vWorld;
out vec2 vUV;
out float vElev;
flat out vec3 vWallN;
__HELPERS__
void main() {
  vec2 uv = aUV;
  #ifdef POINTS
    uv += (vec2(hash(aUV), hash(aUV + 17.3)) - 0.5) * uJitter;
    uv = clamp(uv, 0.0, 1.0);
  #endif
  float e = aBottom > 0.5 ? uBase : heightAt(uv);
  vElev = e;
  vUV = uv;
  vWallN = aWallN;
  vWorld = vec3(uv.x * uSize.x, e * uExag, uv.y * uSize.y);
  gl_Position = uViewProj * vec4(vWorld, 1.0);
  #ifdef POINTS
    // Size in device pixels, shrinking with distance (uPointSize is the size at 1 km).
    gl_PointSize = max(1.0, uPointSize * 1000.0 / max(distance(vWorld, uEye), 1.0) * uRes.y / 1000.0);
  #endif
}`;

const HELPERS = `
uniform sampler2D uHeightTex;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float texelH(ivec2 p) {
  ivec2 s = textureSize(uHeight, 0);
  return texelFetch(uHeight, clamp(p, ivec2(0), s - 1), 0).r;
}
// Bilinear, texel-centre convention, clamped at the edges.
float heightAt(vec2 uv) {
  vec2 s = vec2(textureSize(uHeight, 0));
  vec2 p = uv * s - 0.5;
  ivec2 i = ivec2(floor(p));
  vec2 f = p - floor(p);
  float a = texelH(i), b = texelH(i + ivec2(1, 0)), c = texelH(i + ivec2(0, 1)), d = texelH(i + ivec2(1, 1));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
vec3 normalAt(vec2 uv) {
  vec2 t = uTexel;
  float hl = heightAt(uv - vec2(t.x, 0.0)), hr = heightAt(uv + vec2(t.x, 0.0));
  float hn = heightAt(uv - vec2(0.0, t.y)), hs = heightAt(uv + vec2(0.0, t.y));
  float dx = (hr - hl) * uExag / (2.0 * t.x * uSize.x);
  float dz = (hs - hn) * uExag / (2.0 * t.y * uSize.y);
  return normalize(vec3(-dx, 1.0, -dz));
}`;

const SURFACE_FS = `#version 300 es
precision highp float;
precision highp sampler2D;
in vec3 vWorld;
in vec2 vUV;
in float vElev;
flat in vec3 vWallN;
uniform sampler2D uHeight;
uniform vec2 uSize, uTexel, uRes;
uniform float uExag, uBase;
uniform vec3 uEye;
out vec4 outColor;
__HELPERS__
struct Terrain { vec3 world; vec2 uv; float elev; vec3 normal; float dist; bool wall; };
__STYLE__
void main() {
  Terrain t;
  t.world = vWorld; t.uv = vUV; t.elev = vElev;
  t.wall = dot(vWallN, vWallN) > 0.5;
  t.normal = t.wall ? vWallN : normalAt(vUV);
  t.dist = distance(vWorld, uEye);
  vec4 c = shade(t);
  outColor = vec4(c.rgb * c.a, c.a);   // premultiplied for the compositor
}`;

const DEPTH_FS = `#version 300 es
precision highp float;
out vec4 outColor;
void main() { outColor = vec4(0.0); }`;

// ------------------------------------------------------------------ maths

function perspective(fovY, aspect, near, far) {
  const f = 1 / Math.tan(fovY / 2), nf = 1 / (near - far);
  return [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * nf, -1, 0, 0, 2 * far * near * nf, 0];
}
function lookAt(eye, target, up = [0, 1, 0]) {
  const z = norm(sub(eye, target));
  // Looking (nearly) straight down, "up" is parallel to the view and the basis
  // collapses. Fall back to north-up (world -z), which is what a plan view wants.
  if (Math.hypot(...cross(up, z)) < 1e-4) up = [0, 0, -1];
  const x = norm(cross(up, z)), y = cross(z, x);
  return [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0,
    -dot(x, eye), -dot(y, eye), -dot(z, eye), 1];
}
function mul(a, b) {
  const o = new Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
    o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
  }
  return o;
}
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

// ------------------------------------------------------------------ loading

// `source` is the heightmap's JSON (a URL to fetch), or its contents already
// in hand ({ url, bbox, base, span, min }), which saves a round trip.
async function loadHeightmap(source) {
  const meta = typeof source === 'string' ? await (await fetch(source)).json() : source;
  const url = new URL(meta.url, typeof source === 'string' ? new URL(source, location.href) : location.href).href;
  // colorSpaceConversion 'none' matters: any colour management would corrupt
  // the packed bytes. The PNG/WebP is RGB, so premultiplication is moot.
  const decode = (blob) => createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const download = async (init) => {
    const r = await fetch(url, init);
    if (!r.ok) throw new Error(`terrain3d: heightmap ${r.status}`);
    return r.blob();
  };
  // Use a download the page already started (meta.blob, a promise), if any. If
  // that or its decode fails, fetch once more past every cache: a truncated or
  // stale copy must not leave the drawing blank for good.
  let bmp;
  try {
    bmp = await decode(await (meta.blob ?? download()));
  } catch (err) {
    console.warn('terrain3d: retrying the heightmap', err);
    bmp = await decode(await download({ cache: 'reload' }));
  }
  const c = document.createElement('canvas');
  c.width = bmp.width; c.height = bmp.height;
  const ctx = c.getContext('2d', { willReadFrequently: true, colorSpace: 'srgb' });
  ctx.drawImage(bmp, 0, 0);
  const px = ctx.getImageData(0, 0, bmp.width, bmp.height).data;
  const h = new Float32Array(bmp.width * bmp.height);
  for (let i = 0; i < h.length; i++) h[i] = meta.base + ((px[i * 4] * 256 + px[i * 4 + 1]) / 65535) * meta.span;
  return { meta, w: bmp.width, h: bmp.height, data: h };
}

// ------------------------------------------------------------------ geometry

function buildGrid(n, skirt) {
  const verts = (n + 1) * (n + 1);
  const uv = [], wall = [], bottom = [], idx = [];
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { uv.push(i / n, j / n); wall.push(0, 0, 0); bottom.push(0); }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const a = j * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  if (skirt) {
    // Four walls: north (z=0, faces -z), south (+z), west (-x), east (+x).
    const edges = [
      { at: (k) => [k / n, 0], nrm: [0, 0, -1] },
      { at: (k) => [k / n, 1], nrm: [0, 0, 1] },
      { at: (k) => [0, k / n], nrm: [-1, 0, 0] },
      { at: (k) => [1, k / n], nrm: [1, 0, 0] },
    ];
    for (const e of edges) {
      const start = uv.length / 2;
      for (let k = 0; k <= n; k++) {
        const [u, v] = e.at(k);
        uv.push(u, v, u, v); wall.push(...e.nrm, ...e.nrm); bottom.push(0, 1);
      }
      for (let k = 0; k < n; k++) {
        const a = start + k * 2, b = a + 1, c = a + 2, d = a + 3;
        idx.push(a, b, c, c, b, d, a, c, b, c, d, b); // both windings; culling is off
      }
    }
  }
  return { uv: new Float32Array(uv), wall: new Float32Array(wall), bottom: new Float32Array(bottom), idx: new Uint32Array(idx), verts };
}

// ------------------------------------------------------------------ mount

export async function mountTerrain(canvas, opts) {
  const gl = canvas.getContext('webgl2', { antialias: true, premultipliedAlpha: true, alpha: true, preserveDrawingBuffer: !!opts.preserve });
  if (!gl) return null;

  const o = {
    exaggeration: 1.5, grid: 512, mode: 'surface', skirt: false, occlude: true,
    pointSize: 2, jitter: 1, maxDpr: 2, clear: [0, 0, 0, 0], uniforms: {}, base: null,
    ...opts,
  };
  const hm = await loadHeightmap(o.heightmap);
  const [e0, n0, e1, n1] = hm.meta.bbox;
  const size = [e1 - e0, n1 - n0];
  const base = o.base ?? hm.meta.min - 40;

  // Height texture: R32F, sampled with texelFetch so no float filtering is needed.
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, hm.w, hm.h, 0, gl.RED, gl.FLOAT, hm.data);
  for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.NEAREST);

  const points = o.mode === 'points';
  const compile = (vs, fs) => {
    const prog = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        const log = gl.getShaderInfoLog(sh);
        console.error(log, '\n', src.split('\n').map((l, i) => `${i + 1}: ${l}`).join('\n'));
        throw new Error('terrain3d: shader compile failed: ' + log);
      }
      gl.attachShader(prog, sh);
    }
    for (const [i, n] of ['aUV', 'aWallN', 'aBottom'].entries()) gl.bindAttribLocation(prog, i, n);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error('terrain3d: link failed: ' + gl.getProgramInfoLog(prog));
    return prog;
  };
  const helpers = HELPERS.replace('uniform sampler2D uHeightTex;', '');
  const vsFor = (pts) => (pts ? SURFACE_VS.replace('precision highp float;', 'precision highp float;\n#define POINTS') : SURFACE_VS).replace('__HELPERS__', helpers);
  const fs = SURFACE_FS.replace('__HELPERS__', helpers).replace('__STYLE__', o.style);
  const prog = compile(vsFor(points), fs);
  const depthProg = points && o.occlude ? compile(vsFor(false), DEPTH_FS) : null;

  const mkVao = (g) => {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    for (const [i, arr, k] of [[0, g.uv, 2], [1, g.wall, 3], [2, g.bottom, 1]]) {
      const b = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, arr, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, k, gl.FLOAT, false, 0, 0);
    }
    const ib = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, g.idx, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    return { vao, count: g.idx.length, verts: g.verts };
  };
  const surf = mkVao(buildGrid(o.grid, o.skirt));
  const pts = points ? mkVao(buildGrid(o.pointGrid ?? o.grid, false)) : null;

  const uniforms = { ...o.uniforms };
  let viewProj = null, eye = [0, 0, 0], cssW = 0, cssH = 0, frame = 0, queued = false;

  const setU = (prog, name, v) => {
    const loc = gl.getUniformLocation(prog, name);
    if (loc === null) return;
    if (typeof v === 'number') gl.uniform1f(loc, v);
    else if (typeof v === 'boolean') gl.uniform1i(loc, v ? 1 : 0);
    else if (v.length === 2) gl.uniform2fv(loc, v);
    else if (v.length === 3) gl.uniform3fv(loc, v);
    else if (v.length === 4) gl.uniform4fv(loc, v);
    else if (v.length === 16) gl.uniformMatrix4fv(loc, false, v);
  };
  const toWorld = (E, N, h) => [E - e0, h * o.exaggeration, n1 - N];

  function camera() {
    const aspect = cssW / Math.max(cssH, 1);
    const c = typeof o.camera === 'function' ? o.camera(aspect) : o.camera;
    eye = toWorld(...c.eye);
    const target = toWorld(...c.target);
    // fov is vertical, in degrees. Pass hfov instead to hold the horizontal
    // field (the landscape keeps its width as the hero changes shape).
    let fovY = (c.fov ?? 30) * Math.PI / 180;
    if (c.hfov) fovY = 2 * Math.atan(Math.tan(c.hfov * Math.PI / 360) / aspect);
    if (c.maxFov) fovY = Math.min(fovY, c.maxFov * Math.PI / 180);
    // Far plane must reach the terrain even from a high plan-view camera.
    const far = Math.hypot(size[0], size[1], 2000) * 2 + Math.hypot(...sub(eye, target));
    // `up` is in world space (x east, y up, z south); [0, 0, -1] is north-up.
    viewProj = mul(perspective(fovY, aspect, 20, far), lookAt(eye, target, c.up ?? [0, 1, 0]));
  }

  function draw() {
    queued = false;
    const dpr = Math.min(window.devicePixelRatio || 1, o.maxDpr);
    const w = Math.round(cssW * dpr), h = Math.round(cssH * dpr);
    if (!w || !h) return;
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    camera();
    gl.viewport(0, 0, w, h);
    gl.clearColor(...o.clear);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);

    const common = (p) => {
      gl.useProgram(p);
      setU(p, 'uViewProj', viewProj);
      setU(p, 'uSize', size);
      setU(p, 'uTexel', [1 / hm.w, 1 / hm.h]);
      setU(p, 'uRes', [w, h]);
      setU(p, 'uExag', o.exaggeration);
      setU(p, 'uBase', base);
      setU(p, 'uEye', eye);
      setU(p, 'uPointSize', o.pointSize * dpr);
      setU(p, 'uJitter', o.jitter / (o.pointGrid ?? o.grid));
      gl.uniform1i(gl.getUniformLocation(p, 'uHeight'), 0);
    };
    if (points) {
      if (depthProg) {
        common(depthProg);
        gl.colorMask(false, false, false, false);
        gl.enable(gl.POLYGON_OFFSET_FILL);
        gl.polygonOffset(2, 2);
        gl.bindVertexArray(surf.vao);
        gl.drawElements(gl.TRIANGLES, surf.count, gl.UNSIGNED_INT, 0);
        gl.disable(gl.POLYGON_OFFSET_FILL);
        gl.colorMask(true, true, true, true);
      }
      common(prog);
      for (const [k, v] of Object.entries(uniforms)) setU(prog, k, v);
      gl.bindVertexArray(pts.vao);
      gl.drawArrays(gl.POINTS, 0, pts.verts);
    } else {
      common(prog);
      for (const [k, v] of Object.entries(uniforms)) setU(prog, k, v);
      gl.bindVertexArray(surf.vao);
      gl.drawElements(gl.TRIANGLES, surf.count, gl.UNSIGNED_INT, 0);
    }
    gl.bindVertexArray(null);
    frame++;
    if (frame === 1) canvas.classList.add('is-ready');
    o.onRender?.(api);
  }

  const api = {
    gl, meta: hm.meta,
    /** Queue a redraw on the next animation frame (coalesces repeated calls). */
    render() { if (!queued) { queued = true; requestAnimationFrame(draw); } },
    /** Set a style uniform and redraw. */
    set(name, value) { uniforms[name] = value; api.render(); },
    /** Change options that affect the camera (camera, exaggeration) and redraw. */
    update(partial) { Object.assign(o, partial); api.render(); },
    /** Ground elevation in metres at an OSGB point (bilinear, same as the shader). */
    heightAt(E, N) {
      const x = (E - e0) / size[0] * hm.w - 0.5, y = (n1 - N) / size[1] * hm.h - 0.5;
      const i = Math.max(0, Math.min(hm.w - 2, Math.floor(x))), j = Math.max(0, Math.min(hm.h - 2, Math.floor(y)));
      const fx = Math.min(Math.max(x - i, 0), 1), fy = Math.min(Math.max(y - j, 0), 1);
      const d = hm.data, k = j * hm.w + i;
      return (d[k] * (1 - fx) + d[k + 1] * fx) * (1 - fy) + (d[k + hm.w] * (1 - fx) + d[k + hm.w + 1] * fx) * fy;
    },
    /** CSS pixel position of an OSGB point (h in metres; default: on the ground).
     *  Returns null when the point is behind the camera. */
    project(E, N, h) {
      if (!viewProj) return null;
      const p = toWorld(E, N, h ?? api.heightAt(E, N));
      const m = viewProj;
      const x = m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12];
      const y = m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13];
      const wc = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15];
      if (wc <= 0) return null;
      return { x: (x / wc * 0.5 + 0.5) * cssW, y: (1 - (y / wc * 0.5 + 0.5)) * cssH };
    },
    destroy() { ro.disconnect(); },
  };

  const ro = new ResizeObserver(([entry]) => {
    const r = entry.contentRect;
    if (r.width !== cssW || r.height !== cssH) { cssW = r.width; cssH = r.height; api.render(); }
  });
  ro.observe(canvas);
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); canvas.classList.remove('is-ready'); });
  const rect = canvas.getBoundingClientRect();
  cssW = rect.width; cssH = rect.height;
  api.render();
  return api;
}

// ------------------------------------------------------------------ sun

/** Sun azimuth (degrees clockwise from north) and altitude (degrees) for a
 *  date at a latitude/longitude. NOAA's simplified algorithm; good to a
 *  fraction of a degree, which is plenty for lighting a hillside. */
export function sunPosition(date = new Date(), lat = 54.4214, lon = -1.2370) {
  const rad = Math.PI / 180;
  const jd = date.getTime() / 86400000 + 2440587.5;
  const n = jd - 2451545.0;
  const L = (280.46 + 0.9856474 * n) % 360;
  const g = ((357.528 + 0.9856003 * n) % 360) * rad;
  const lambda = (L + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * rad;
  const eps = (23.439 - 0.0000004 * n) * rad;
  const ra = Math.atan2(Math.cos(eps) * Math.sin(lambda), Math.cos(lambda));
  const dec = Math.asin(Math.sin(eps) * Math.sin(lambda));
  const gmst = (18.697374558 + 24.06570982441908 * n) % 24;
  const lst = (gmst * 15 + lon) * rad;
  const ha = lst - ra;
  const phi = lat * rad;
  const alt = Math.asin(Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(ha));
  const az = Math.atan2(-Math.sin(ha), Math.tan(dec) * Math.cos(phi) - Math.sin(phi) * Math.cos(ha));
  return { azimuth: ((az / rad) + 360) % 360, altitude: alt / rad };
}

/** World-space unit vector pointing towards a light at azimuth/altitude
 *  (degrees). World x is east, y up, z south. */
export function lightDir(azimuth, altitude) {
  const a = azimuth * Math.PI / 180, e = altitude * Math.PI / 180;
  return [Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)];
}
