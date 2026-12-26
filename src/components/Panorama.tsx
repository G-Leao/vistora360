import { useEffect, useRef } from 'react';
import { clamp, normalizeYaw, pickYawPitch } from '../lib/math';

export interface CameraState {
  yaw: number;
  pitch: number;
  fov: number;
}

interface Props {
  image: string;
  camera: CameraState;
  onCameraChange: (cam: CameraState) => void;
  /** Chamado num toque/clique sem arrastar (usado pelo editor para criar portas). */
  onPick?: (yaw: number, pitch: number) => void;
  autoRotate?: boolean;
}

const VERT = `
attribute vec2 aPos;
varying vec2 vUv;
void main(){ vUv = aPos; gl_Position = vec4(aPos, 0.0, 1.0); }
`;

const FRAG = `
precision highp float;
varying vec2 vUv;
uniform sampler2D uTex;
uniform float uYaw;
uniform float uPitch;
uniform float uTanV;
uniform float uAspect;
const float PI = 3.141592653589793;
void main(){
  vec3 dir = normalize(vec3(vUv.x * uTanV * uAspect, vUv.y * uTanV, -1.0));
  float cp = cos(uPitch), sp = sin(uPitch);
  dir = vec3(dir.x, cp * dir.y - sp * dir.z, sp * dir.y + cp * dir.z);
  float cy = cos(uYaw), sy = sin(uYaw);
  dir = vec3(cy * dir.x - sy * dir.z, dir.y, sy * dir.x + cy * dir.z);
  float u = atan(dir.x, -dir.z) / (2.0 * PI) + 0.5;
  float v = asin(clamp(dir.y, -1.0, 1.0)) / PI + 0.5;
  gl_FragColor = texture2D(uTex, vec2(u, v));
}
`;

function compile(gl: WebGLRenderingContext, type: number, src: string): WebGLShader {
  const shader = gl.createShader(type)!;
  gl.shaderSource(shader, src);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    throw new Error(gl.getShaderInfoLog(shader) ?? 'shader error');
  }
  return shader;
}

/**
 * Visualizador de panorama equiretangular em WebGL.
 * Arrastar para olhar ao redor, roda/pinça para zoom.
 */
export default function Panorama({ image, camera, onCameraChange, onPick, autoRotate }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const camRef = useRef(camera);
  camRef.current = camera;
  const cbRef = useRef({ onCameraChange, onPick });
  cbRef.current = { onCameraChange, onPick };
  const autoRef = useRef(autoRotate);
  autoRef.current = autoRotate;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const gl = canvas.getContext('webgl', { antialias: false });
    if (!gl) return;

    const program = gl.createProgram()!;
    gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, VERT));
    gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(program);
    gl.useProgram(program);

    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
      gl.STATIC_DRAW,
    );
    const aPos = gl.getAttribLocation(program, 'aPos');
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

    const uYaw = gl.getUniformLocation(program, 'uYaw');
    const uPitch = gl.getUniformLocation(program, 'uPitch');
    const uTanV = gl.getUniformLocation(program, 'uTanV');
    const uAspect = gl.getUniformLocation(program, 'uAspect');

    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    // Placeholder escuro enquanto a foto carrega.
    gl.texImage2D(
      gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE,
      new Uint8Array([16, 22, 19, 255]),
    );

    let cancelled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (cancelled) return;
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    };
    img.src = image;

    let raf = 0;
    const render = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.round(canvas.clientWidth * dpr);
      const h = Math.round(canvas.clientHeight * dpr);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        gl.viewport(0, 0, w, h);
      }
      if (autoRef.current) {
        const c = camRef.current;
        cbRef.current.onCameraChange({ ...c, yaw: normalizeYaw(c.yaw + 0.045) });
      }
      const c = camRef.current;
      gl.uniform1f(uYaw, (c.yaw * Math.PI) / 180);
      gl.uniform1f(uPitch, (c.pitch * Math.PI) / 180);
      gl.uniform1f(uTanV, Math.tan(((c.fov / 2) * Math.PI) / 180));
      gl.uniform1f(uAspect, canvas.clientWidth / Math.max(1, canvas.clientHeight));
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      raf = requestAnimationFrame(render);
    };
    raf = requestAnimationFrame(render);

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      gl.deleteTexture(texture);
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
    };
  }, [image]);

  // ---- gestos ----
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{ moved: number; pinchDist: number; startFov: number }>({
    moved: 0,
    pinchDist: 0,
    startFov: 72,
  });

  function onPointerDown(e: React.PointerEvent<HTMLCanvasElement>) {
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    gesture.current.moved = 0;
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      gesture.current.pinchDist = Math.hypot(a.x - b.x, a.y - b.y);
      gesture.current.startFov = camRef.current.fov;
    }
  }

  function onPointerMove(e: React.PointerEvent<HTMLCanvasElement>) {
    const prev = pointers.current.get(e.pointerId);
    if (!prev) return;
    const dx = e.clientX - prev.x;
    const dy = e.clientY - prev.y;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    gesture.current.moved += Math.abs(dx) + Math.abs(dy);
    const c = camRef.current;

    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      if (gesture.current.pinchDist > 0) {
        const fov = clamp(
          gesture.current.startFov * (gesture.current.pinchDist / dist),
          35,
          100,
        );
        cbRef.current.onCameraChange({ ...c, fov });
      }
      return;
    }
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const degPerPx = c.fov / Math.max(1, rect.height);
    cbRef.current.onCameraChange({
      ...c,
      yaw: normalizeYaw(c.yaw - dx * degPerPx),
      pitch: clamp(c.pitch + dy * degPerPx, -80, 80),
    });
  }

  function onPointerUp(e: React.PointerEvent<HTMLCanvasElement>) {
    const wasTap = pointers.current.size === 1 && gesture.current.moved < 6;
    pointers.current.delete(e.pointerId);
    if (wasTap && cbRef.current.onPick) {
      const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
      const ndcX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ndcY = 1 - ((e.clientY - rect.top) / rect.height) * 2;
      const c = camRef.current;
      const { yaw, pitch } = pickYawPitch(
        ndcX, ndcY, c.yaw, c.pitch, c.fov, rect.width / Math.max(1, rect.height),
      );
      cbRef.current.onPick(yaw, pitch);
    }
  }

  function onWheel(e: React.WheelEvent<HTMLCanvasElement>) {
    const c = camRef.current;
    cbRef.current.onCameraChange({ ...c, fov: clamp(c.fov + Math.sign(e.deltaY) * 4, 35, 100) });
  }

  return (
    <canvas
      ref={canvasRef}
      className="panorama-canvas"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onWheel={onWheel}
      aria-label="Foto 360° do cômodo. Arraste para olhar ao redor."
    />
  );
}
