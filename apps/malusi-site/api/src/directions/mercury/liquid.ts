import type { Drop } from "./orbit";

export const MAX_DROPS = 20;

const vertex = `#version 300 es
in vec2 corner;
void main() { gl_Position = vec4(corner, 0.0, 1.0); }`;

/**
 * Metaballs shaded as polished metal. Each drop adds r²/d² to a field; for a lone drop
 * that makes 1/field the squared distance from its centre, so the surface normal of a
 * perfect sphere falls out directly and merging drops blend smoothly between spheres.
 */
const fragment = `#version 300 es
precision highp float;
uniform vec2 size;
uniform float scale;
uniform float time;
uniform int count;
uniform vec3 drops[${MAX_DROPS}];
uniform vec3 dark;
uniform vec3 mid;
uniform vec3 pink;
uniform vec3 blue;
uniform vec3 mint;
out vec4 colour;

float field(vec2 p, out vec2 slope) {
  float total = 0.0;
  slope = vec2(0.0);
  for (int i = 0; i < ${MAX_DROPS}; i++) {
    if (i >= count) break;
    vec2 away = p - drops[i].xy;
    float near = max(dot(away, away), 1.0);
    float pull = drops[i].z * drops[i].z / near;
    total += pull * pull;
    slope += away * pull * pull / near;
  }
  return total;
}

vec3 room(vec3 r) {
  float y = r.y * 0.5 + 0.5 + 0.05 * sin(r.x * 4.0 + time * 0.5);
  vec3 c = mix(dark, mid, smoothstep(0.02, 0.3, y));
  c = mix(c, pink, smoothstep(0.24, 0.42, y));
  c = mix(c, dark, smoothstep(0.43, 0.5, y));
  c = mix(c, vec3(1.0), smoothstep(0.51, 0.57, y));
  c = mix(c, blue, smoothstep(0.62, 0.78, y));
  c = mix(c, mid, smoothstep(0.78, 0.9, y));
  return mix(c, vec3(1.0), smoothstep(0.9, 0.97, y));
}

void main() {
  vec2 p = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y) / scale;
  vec2 slope;
  float f = sqrt(field(p + vec2(0.0, -26.0), slope));
  float shade = smoothstep(0.42, 1.25, f) * 0.2;
  f = sqrt(field(p, slope));
  float edge = fwidth(f);
  float cover = smoothstep(1.0 - edge, 1.0 + edge, f);
  vec2 tilt = normalize(slope + 1e-9) * sqrt(min(1.0 / f, 1.0));
  tilt += 0.055 * vec2(sin(p.y * 0.021 + time * 0.8), cos(p.x * 0.019 - time * 0.7));
  float up = sqrt(max(1.0 - dot(tilt, tilt), 0.0));
  vec3 n = normalize(vec3(tilt.x, -tilt.y, up));
  vec3 r = reflect(vec3(0.0, 0.0, -1.0), n);
  vec3 c = room(r);
  float rim = pow(1.0 - up, 2.4);
  vec3 film = mix(mix(pink, mint, 0.5 + 0.5 * sin(tilt.x * 5.0 + time * 0.3)), blue, 0.5 + 0.5 * tilt.y);
  c = mix(c, film, 0.28 + rim * 0.5);
  c += pow(max(dot(n, normalize(vec3(-0.5, 0.75, 0.62))), 0.0), 60.0) * 0.9;
  colour = vec4(c * cover + dark * shade * (1.0 - cover), cover + shade * (1.0 - cover));
}`;

export interface Liquid {
  readonly draw: (drops: ReadonlyArray<Drop>, seconds: number) => void;
  readonly resize: (width: number, height: number) => void;
}

/** Reads a palette token as the linear 0–1 triplet the shader wants. */
const tokenColour = (canvas: HTMLCanvasElement, name: string): [number, number, number] => {
  const hex = getComputedStyle(canvas).getPropertyValue(name).trim().slice(1);
  const value = Number.parseInt(hex, 16) || 0;
  return [(value >> 16) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255];
};

/** Starts the shader on a canvas, or returns `undefined` where WebGL 2 is not available. */
export const pour = (canvas: HTMLCanvasElement): Liquid | undefined => {
  const gl = canvas.getContext("webgl2", { alpha: true, antialias: false });
  const program = gl?.createProgram();
  if (!gl || !program) return undefined;
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(type);
    if (!shader) return undefined;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return undefined;
  gl.useProgram(program);

  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const corner = gl.getAttribLocation(program, "corner");
  gl.enableVertexAttribArray(corner);
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);

  const at = (name: string) => gl.getUniformLocation(program, name);
  for (const [name, token] of [
    ["dark", "--chrome-3"],
    ["mid", "--chrome-2"],
    ["pink", "--sheen-1"],
    ["blue", "--sheen-2"],
    ["mint", "--sheen-4"],
  ] as const) {
    gl.uniform3fv(at(name), tokenColour(canvas, token));
  }
  const [size, scale, time, count, drops] = ["size", "scale", "time", "count", "drops"].map(at);

  return {
    resize: (width, height) => {
      const density = Math.min(devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(width * density);
      canvas.height = Math.round(height * density);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(size ?? null, canvas.width, canvas.height);
      gl.uniform1f(scale ?? null, density);
    },
    draw: (all, seconds) => {
      const shown = all.slice(0, MAX_DROPS);
      gl.uniform1f(time ?? null, seconds);
      gl.uniform1i(count ?? null, shown.length);
      gl.uniform3fv(drops ?? null, new Float32Array(shown.flatMap(({ x, y, r }) => [x, y, r])));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
};
