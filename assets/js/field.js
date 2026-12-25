const VERTEX = `#version 300 es
in vec2 corner; in vec4 a; in vec4 b; in vec3 color; in vec3 seed;
uniform float progress, time, motion;
uniform vec2 res, pointer;
// x, y, pixels per stage unit, triangle size
uniform vec4 placeA, placeB;
// yaw, opacity, opacity of triangles outside the stage
uniform vec3 lookA, lookB;
// How much each shape moves as a motion signal
uniform vec2 wave;
// x, y of the watch and the phone; then the strength and the reach of their pulses
uniform vec4 sources;
uniform vec2 pulse;
out vec3 vBary; out vec4 vColor; flat out float vPx;

vec3 turn(vec3 p, float t) { float c = cos(t), s = sin(t); return vec3(p.x * c + p.z * s, -p.y, p.z * c - p.x * s); }
float reach(vec3 p, float outside) { return mix(1., outside, smoothstep(1.35, 1.5, max(abs(p.x), abs(p.y)))); }

float signal(vec3 p) {
  float t = time * motion, lane = p.y * 7.;
  float shake = sin(p.x * 23. - t * 2.1 + lane) * .5 + sin(p.x * 51. - t * 3.3 + lane * 2.) * .4 + sin(p.x * 9. + t * .9 - lane) * .3;
  return shake * mix(.012, .21, smoothstep(-.55, .5, p.x));
}
float ring(vec2 p, vec2 source, float offset) {
  float age = fract(time / 4. + offset), gap = (distance(p, source) - age * pulse.y) / (pulse.y * .045);
  return exp(-gap * gap) * (1. - age) * pulse.x;
}

void main() {
  float t = clamp(progress * 1.45 - seed.x * .45, 0., 1.);
  t = t * t * (3. - 2. * t);
  vec3 pa = turn(a.xyz, lookA.x), pb = turn(b.xyz, lookB.x);
  pa.y += wave.x * signal(a.xyz);
  pb.y += wave.y * signal(b.xyz);
  vec2 from = placeA.xy + pa.xy * placeA.z * (1. + pa.z * .12);
  vec2 to = placeB.xy + pb.xy * placeB.z * (1. + pb.z * .12);
  vec2 p = mix(from, to, t), d = to - from;
  p += vec2(-d.y, d.x) * sin(t * 3.14159) * (seed.y - .5) * .55 * motion;

  float held = mix(a.w, b.w, t);
  float alpha = mix(a.w * lookA.y * reach(pa, lookA.z), b.w * lookB.y * reach(pb, lookB.z), t) * (1. - .5 * sin(t * 3.14159) * min(1., length(d) / 40.));
  float loose = 1. - smoothstep(.1, .42, held);
  p += motion * vec2(sin(time * .35 + seed.x * 40.), cos(time * .3 + seed.y * 40.)) * (1. + loose * 14.);

  vec2 away = p - pointer;
  float near = exp(-dot(away, away) / 9800.);
  p += normalize(away + .001) * near * 46. * motion;

  float hit = pulse.x > 0. ? max(ring(p, sources.xy, 0.), ring(p, sources.zw, .5)) : 0.;
  p.y -= hit * 5.;

  float depth = mix(pa.z, pb.z, t);
  float s = mix(placeA.w, placeB.w, t) * (.65 + seed.z * .8) * (1. + depth * .6);
  float r = seed.y * 6.283 + motion * time * (seed.x - .5) * .5;
  vec2 q = mat2(cos(r), sin(r), -sin(r), cos(r)) * corner * s;
  vec2 clip = (p + q) / res * 2. - 1.;
  gl_Position = vec4(clip.x, -clip.y, 0., 1.);
  vBary = corner.y > .9 ? vec3(1, 0, 0) : corner.x > 0. ? vec3(0, 1, 0) : vec3(0, 0, 1);
  vPx = s * 1.5;
  vColor = vec4(color * (1. + near * .7 + hit * .9), alpha * (.8 + depth * .9) * (1. + hit * 1.5));
}`;

const FRAGMENT = `#version 300 es
precision highp float;
in vec3 vBary; in vec4 vColor; flat in float vPx;
out vec4 result;
void main() {
  float edge = min(vBary.x, min(vBary.y, vBary.z)) * vPx;
  float line = 1. - smoothstep(.45, 1.45, edge);
  float alpha = clamp(vColor.a, 0., 1.) * max(line, .1);
  result = vec4(vColor.rgb * alpha, alpha);
}`;

const UNIFORMS = ['progress', 'time', 'motion', 'res', 'pointer', 'placeA', 'placeB', 'lookA', 'lookB', 'wave', 'sources', 'pulse'];

/** Draws one outlined triangle per hour, part way between two shapes. */
export class Field {
  time = 0;
  motion = 1;
  pointer = [-9999, -9999];
  sources = [0, 0, 0, 0];
  pulse = [0, 1];

  constructor(canvas, shapes, colors) {
    const gl = canvas.getContext('webgl2', { antialias: false });
    if (!gl) throw new Error('WebGL2 is unavailable');
    this.gl = gl;
    this.canvas = canvas;
    this.count = colors.length / 3;

    const program = this.program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) || 'Shader link failed');
    gl.useProgram(program);
    this.uniforms = Object.fromEntries(UNIFORMS.map(name => [name, gl.getUniformLocation(program, name)]));

    const seed = Float32Array.from({ length: this.count * 3 }, (_, i) => (Math.sin(i * 127.1 + 11.7) * 43758.5453) % 1 * 0.5 + 0.5);
    this.bind('corner', this.buffer(new Float32Array([0, 1, 0.866, -0.5, -0.866, -0.5])), 2, 0);
    this.bind('color', this.buffer(colors), 3, 1);
    this.bind('seed', this.buffer(seed), 3, 1);
    this.shapes = Object.fromEntries(Object.entries(shapes).map(([name, data]) => [name, this.buffer(data)]));
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }

  buffer(data) {
    const { gl } = this, buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    return buffer;
  }

  bind(name, buffer, size, divisor) {
    const { gl } = this, location = gl.getAttribLocation(this.program, name);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, size, gl.FLOAT, false, 0, 0);
    gl.vertexAttribDivisor(location, divisor);
  }

  resize(width, height, ratio) {
    this.size = [width, height];
    this.canvas.width = width * ratio;
    this.canvas.height = height * ratio;
    this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
  }

  /** A place is {x, y, scale, size, yaw, alpha, outside} in CSS pixels. */
  draw(from, to, progress, placeA, placeB) {
    const { gl, uniforms: u } = this;
    gl.clear(gl.COLOR_BUFFER_BIT);
    if (!placeA.alpha && !placeB.alpha) return;
    this.bind('a', this.shapes[from], 4, 1);
    this.bind('b', this.shapes[to], 4, 1);
    gl.uniform1f(u.progress, progress);
    gl.uniform1f(u.time, this.time);
    gl.uniform1f(u.motion, this.motion);
    gl.uniform2f(u.res, ...this.size);
    gl.uniform2f(u.pointer, ...this.pointer);
    gl.uniform4f(u.placeA, placeA.x, placeA.y, placeA.scale, placeA.size);
    gl.uniform4f(u.placeB, placeB.x, placeB.y, placeB.scale, placeB.size);
    gl.uniform3f(u.lookA, placeA.yaw, placeA.alpha, placeA.outside);
    gl.uniform3f(u.lookB, placeB.yaw, placeB.alpha, placeB.outside);
    gl.uniform2f(u.wave, +(from === 'signal'), +(to === 'signal'));
    gl.uniform4f(u.sources, ...this.sources);
    gl.uniform2f(u.pulse, ...this.pulse);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 3, this.count);
  }
}
