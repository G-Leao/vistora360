/** Geometria do panorama 360°: projeção de hotspots e picking. */

export const D2R = Math.PI / 180;
export const R2D = 180 / Math.PI;

export function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

/** Normaliza um ângulo para o intervalo (-180, 180]. */
export function normalizeYaw(yaw: number): number {
  let y = yaw % 360;
  if (y > 180) y -= 360;
  if (y <= -180) y += 360;
  return y;
}

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/**
 * Vetor direção de um ponto do panorama.
 * yaw 0 olha para -Z; yaw positivo gira para a direita; pitch positivo olha para cima.
 */
export function directionFromYawPitch(yawDeg: number, pitchDeg: number): Vec3 {
  const yaw = yawDeg * D2R;
  const pitch = pitchDeg * D2R;
  return {
    x: Math.cos(pitch) * Math.sin(yaw),
    y: Math.sin(pitch),
    z: -Math.cos(pitch) * Math.cos(yaw),
  };
}

export function yawPitchFromDirection(d: Vec3): { yaw: number; pitch: number } {
  const len = Math.hypot(d.x, d.y, d.z) || 1;
  return {
    yaw: normalizeYaw(Math.atan2(d.x, -d.z) * R2D),
    pitch: Math.asin(clamp(d.y / len, -1, 1)) * R2D,
  };
}

function cross(a: Vec3, b: Vec3): Vec3 {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

function normalize(v: Vec3): Vec3 {
  const len = Math.hypot(v.x, v.y, v.z) || 1;
  return { x: v.x / len, y: v.y / len, z: v.z / len };
}

export interface CameraBasis {
  forward: Vec3;
  right: Vec3;
  up: Vec3;
}

export function cameraBasis(yawDeg: number, pitchDeg: number): CameraBasis {
  const forward = directionFromYawPitch(yawDeg, pitchDeg);
  const right = normalize(cross(forward, { x: 0, y: 1, z: 0 }));
  const up = cross(right, forward);
  return { forward, right, up };
}

export interface ScreenPoint {
  /** Posição em % da largura/altura da tela. */
  x: number;
  y: number;
  visible: boolean;
}

/** Projeta um hotspot (yaw/pitch) para a tela dada a câmera atual. */
export function projectHotspot(
  hotspotYaw: number,
  hotspotPitch: number,
  camYaw: number,
  camPitch: number,
  fovDeg: number,
  aspect: number,
): ScreenPoint {
  const { forward, right, up } = cameraBasis(camYaw, camPitch);
  const d = directionFromYawPitch(hotspotYaw, hotspotPitch);
  const cx = d.x * right.x + d.y * right.y + d.z * right.z;
  const cy = d.x * up.x + d.y * up.y + d.z * up.z;
  const cz = d.x * forward.x + d.y * forward.y + d.z * forward.z;
  if (cz <= 0.05) return { x: 50, y: 50, visible: false };
  const tanV = Math.tan((fovDeg / 2) * D2R);
  const tanH = tanV * aspect;
  const ndcX = cx / cz / tanH;
  const ndcY = cy / cz / tanV;
  return {
    x: (ndcX * 0.5 + 0.5) * 100,
    y: (0.5 - ndcY * 0.5) * 100,
    visible: Math.abs(ndcX) < 1.15 && Math.abs(ndcY) < 1.15,
  };
}

/** Converte um toque na tela (NDC -1..1) de volta para yaw/pitch do panorama. */
export function pickYawPitch(
  ndcX: number,
  ndcY: number,
  camYaw: number,
  camPitch: number,
  fovDeg: number,
  aspect: number,
): { yaw: number; pitch: number } {
  const { forward, right, up } = cameraBasis(camYaw, camPitch);
  const tanV = Math.tan((fovDeg / 2) * D2R);
  const tanH = tanV * aspect;
  const a = ndcX * tanH;
  const b = ndcY * tanV;
  const d: Vec3 = {
    x: right.x * a + up.x * b + forward.x,
    y: right.y * a + up.y * b + forward.y,
    z: right.z * a + up.z * b + forward.z,
  };
  return yawPitchFromDirection(d);
}
