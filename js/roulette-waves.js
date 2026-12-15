// Slow mahogany waves behind the roulette screen. A plain-JS port of the "Waves" shader
// background from the 21st.dev Shader Builder, trimmed to what this screen uses (no pointer
// effects, no blur, no OKLab mixing) and recoloured to the wheel's wood and brass.
// waves(host) puts one WebGL canvas behind the host's content and returns a stop function.

const COLOURS = ['#08070A', '#140A09', '#2E140D', '#4A2213', '#2E140D', '#140A09', '#08070A'];
const LOOK = { scale: 1.08, intensity: 0.62, warp: 0.24, detail: 2.912, contrast: 1.1, vignette: 0.55, grain: 0.035, seed: 1, rotate: 4.0841, speed: 0.35 };

const VERT = `attribute vec2 a_position;
void main() { gl_Position = vec4(a_position, 0.0, 1.0); }`;

const FRAG = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec3 u_colors[8];
uniform vec4 u_scene;  // resolution.xy, time, colour count
uniform vec4 u_shape;  // scale, intensity, warp, detail
uniform vec4 u_finish; // contrast, vignette, grain, rotate
uniform float u_seed;

float hash21(vec2 p) {
#ifndef GL_FRAGMENT_PRECISION_HIGH
  p = mod(p, 31.0);
#endif
  p = fract(p * vec2(234.34, 435.345));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}
float grainHash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
             mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.03 + vec2(17.0, 9.2); a *= 0.5; }
  return v;
}
vec3 palette(float x) {
  float n = max(u_scene.w - 1.0, 1.0), f = clamp(x, 0.0, 1.0) * n;
  vec3 col = u_colors[0];
  for (int i = 0; i < 7; i++)
    if (float(i) < n) col = mix(col, u_colors[i + 1], smoothstep(0.0, 1.0, clamp(f - float(i), 0.0, 1.0)));
  return col;
}
void main() {
  vec2 res = u_scene.xy;
  float t = u_scene.z;
  vec2 uv = gl_FragCoord.xy / res;
  vec2 screenUv = uv;
  vec2 p = (gl_FragCoord.xy - 0.5 * res) / min(res.x, res.y);
  p *= u_shape.x;
  float cr = cos(u_finish.w), sr = sin(u_finish.w);
  p = mat2(cr, -sr, sr, cr) * p;
  p += u_shape.z * (vec2(fbm(p * u_shape.w + u_seed), fbm(p * u_shape.w + vec2(5.2, 1.3))) - 0.5);
  float y = uv.y + sin(uv.x * (3.0 + u_shape.y * 9.0) + t * 0.8) * 0.08 + (fbm(p * 2.0 + t * 0.1) - 0.5) * u_shape.y * 0.6;
  vec3 col = palette(y);
  col = (col - 0.5) * u_finish.x + 0.5;
  float vd = length(screenUv - 0.5) * 1.41421356;
  col *= 1.0 - u_finish.y * smoothstep(0.35, 1.0, vd);
  col += (grainHash(gl_FragCoord.xy + vec2(u_seed * 17.0, u_seed * 31.0)) - 0.5) * u_finish.z;
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}`;

const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);

export function waves(host) {
  const canvas = document.createElement('canvas');
  canvas.className = 'rl-waves';
  canvas.setAttribute('aria-hidden', 'true');
  const gl = canvas.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' });
  if (!gl) return () => {};
  host.prepend(canvas);

  const shader = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const prog = gl.createProgram(), vs = shader(gl.VERTEX_SHADER, VERT), fs = shader(gl.FRAGMENT_SHADER, FRAG);
  gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
  gl.deleteShader(vs); gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { canvas.remove(); return () => {}; }
  gl.useProgram(prog);

  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'a_position');
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

  const u = n => gl.getUniformLocation(prog, n);
  const colours = COLOURS.slice(0, 8).map(rgb);
  while (colours.length < 8) colours.push(colours.at(-1));
  gl.uniform3fv(u('u_colors'), new Float32Array(colours.flat()));
  gl.uniform4f(u('u_shape'), LOOK.scale, LOOK.intensity, LOOK.warp, LOOK.detail);
  gl.uniform4f(u('u_finish'), LOOK.contrast, LOOK.vignette, LOOK.grain, LOOK.rotate);
  gl.uniform1f(u('u_seed'), LOOK.seed);
  const scene = u('u_scene');

  // It is a soft background, so one canvas pixel per CSS pixel is plenty.
  const fit = () => {
    const r = canvas.getBoundingClientRect(), k = Math.min(1, Math.sqrt(1.2e6 / Math.max(1, r.width * r.height)));
    const w = Math.max(1, Math.round(r.width * k)), h = Math.max(1, Math.round(r.height * k));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; gl.viewport(0, 0, w, h); }
  };
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const start = performance.now();
  let raf = 0, stopped = false;
  const draw = now => {
    raf = 0;
    if (stopped) return;
    fit();
    gl.uniform4f(scene, canvas.width, canvas.height, still.matches ? 0 : (now - start) / 1000 * LOOK.speed, COLOURS.length);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (!still.matches && document.visibilityState === 'visible') raf = requestAnimationFrame(draw);
  };
  const wake = () => { if (!raf && !stopped) raf = requestAnimationFrame(draw); };
  const ro = new ResizeObserver(wake);
  ro.observe(canvas);
  document.addEventListener('visibilitychange', wake);
  still.addEventListener('change', wake);
  wake();

  return () => {
    stopped = true;
    cancelAnimationFrame(raf);
    ro.disconnect();
    document.removeEventListener('visibilitychange', wake);
    still.removeEventListener('change', wake);
    gl.deleteBuffer(buf); gl.deleteProgram(prog);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    canvas.remove();
  };
}
