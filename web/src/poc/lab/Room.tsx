'use client';

import { useEffect, useRef } from 'react';
import { hexToRgb } from '@/ui/color';
import { CELL } from './dither';

const VERTEX = `#version 300 es
in vec2 at; void main() { gl_Position = vec4(at, 0.0, 1.0); }`;

const FRAGMENT = `#version 300 es
precision highp float;
uniform vec2 uSize; uniform float uDpr, uCell; uniform bool uCorner, uTall; uniform vec4 uBoard; uniform vec3 uColors[5];
out vec4 color;

float bayer(ivec2 p) {
  int v = 0;
  for (int i = 0; i < 3; i++) { int x = (p.x >> i) & 1, y = (p.y >> i) & 1; v = v * 4 + ((x ^ y) * 2 + y); }
  return (float(v) + 0.5) / 64.0;
}
/** How light it is at a place, from the bottom left in CSS pixels. uBoard is the box the keyboard has: left, right, bottom, top. */
float light(vec2 p) {
  if (uCorner) { vec2 q = p / uSize; return 0.72 * clamp(1.05 - length((q - vec2(1.05, -0.15)) * vec2(0.75, 0.95)), 0.0, 1.0); }
  float wide = uBoard.y - uBoard.x, middle = (uBoard.x + uBoard.y) * 0.5;
  // From under the keyboard, or from over it when what there is to choose stands below.
  vec2 from = uTall ? vec2(middle, uSize.y + wide * 0.10) : vec2(middle, min(0.0, uBoard.z) - wide * 0.14);
  float v = smoothstep(wide * (uTall ? 0.72 : 0.80), wide * 0.04, length((p - from) * vec2(0.86, 1.0)));
  // It ends before the words begin.
  float clear = uTall ? smoothstep(uBoard.z - 20.0, uBoard.z + wide * 0.16, p.y) : smoothstep(uBoard.y + 60.0, uBoard.y - wide * 0.16, p.x);
  return (uTall ? 0.56 : 0.78) * v * clear;
}
void main() {
  ivec2 cell = ivec2(floor(gl_FragCoord.xy / uDpr / uCell));
  float v = light((vec2(cell) + 0.5) * uCell) * 4.0;
  color = vec4(uColors[int(min(4.0, floor(v + bayer(cell))))], 1.0);
}`;

export interface Box {
  left: number;
  right: number;
  bottom: number;
  top: number;
}

/** The light in the room, in cells. Drawn once, and again when the window or the colours change. `board` leaves it in a corner if there's none. */
export function Room({ colors, board, tall }: { colors: readonly string[]; board?: Box; tall?: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const context = useRef<{ gl: WebGL2RenderingContext; at(name: string): WebGLUniformLocation | null } | null>(null);

  useEffect(() => {
    const gl = canvas.current!.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'low-power' });
    if (!gl) return;
    const program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(shader));
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const at = gl.getAttribLocation(program, 'at');
    gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
    context.current = { gl, at: (name) => gl.getUniformLocation(program, name) };
  }, []);

  useEffect(() => {
    const el = canvas.current!;
    const draw = () => {
      if (!context.current || !el.clientWidth) return;
      const { gl, at } = context.current;
      const dpr = Math.min(3, devicePixelRatio);
      const [w, h] = [el.clientWidth * dpr, el.clientHeight * dpr].map(Math.round);
      if (el.width !== w || el.height !== h) Object.assign(el, { width: w, height: h });
      gl.viewport(0, 0, w, h);
      gl.uniform2f(at('uSize'), el.clientWidth, el.clientHeight);
      gl.uniform1f(at('uDpr'), dpr);
      gl.uniform1f(at('uCell'), board ? 3 : CELL);
      gl.uniform1i(at('uCorner'), Number(!board));
      gl.uniform1i(at('uTall'), Number(!!tall));
      if (board) gl.uniform4f(at('uBoard'), board.left, el.clientWidth - board.right, board.bottom, el.clientHeight - board.top);
      gl.uniform3fv(at('uColors'), colors.flatMap((c) => hexToRgb(c)!.map((v) => v / 255)));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    const size = new ResizeObserver(draw);
    size.observe(el);
    return () => size.disconnect();
  }, [colors, board, tall]);
  return <canvas ref={canvas} className="room" aria-hidden />;
}
