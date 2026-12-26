import { describe, expect, it } from 'vitest';
import {
  directionFromYawPitch,
  normalizeYaw,
  pickYawPitch,
  projectHotspot,
  yawPitchFromDirection,
} from './math';

describe('normalizeYaw', () => {
  it('mantém ângulos dentro do intervalo', () => {
    expect(normalizeYaw(0)).toBe(0);
    expect(normalizeYaw(179)).toBe(179);
    expect(normalizeYaw(-179)).toBe(-179);
  });
  it('dá a volta completa', () => {
    expect(normalizeYaw(190)).toBe(-170);
    expect(normalizeYaw(-190)).toBe(170);
    expect(normalizeYaw(720)).toBe(0);
  });
});

describe('direção <-> yaw/pitch', () => {
  it('yaw 0 aponta para -Z', () => {
    const d = directionFromYawPitch(0, 0);
    expect(d.x).toBeCloseTo(0);
    expect(d.y).toBeCloseTo(0);
    expect(d.z).toBeCloseTo(-1);
  });
  it('faz round-trip', () => {
    for (const [yaw, pitch] of [
      [30, 10],
      [-120, -25],
      [179, 40],
      [-45, 0],
    ]) {
      const back = yawPitchFromDirection(directionFromYawPitch(yaw, pitch));
      expect(back.yaw).toBeCloseTo(yaw, 5);
      expect(back.pitch).toBeCloseTo(pitch, 5);
    }
  });
});

describe('projectHotspot', () => {
  it('hotspot bem na frente cai no centro da tela', () => {
    const p = projectHotspot(20, 0, 20, 0, 72, 16 / 9);
    expect(p.visible).toBe(true);
    expect(p.x).toBeCloseTo(50, 4);
    expect(p.y).toBeCloseTo(50, 4);
  });
  it('hotspot atrás da câmera fica invisível', () => {
    const p = projectHotspot(180, 0, 0, 0, 72, 16 / 9);
    expect(p.visible).toBe(false);
  });
  it('hotspot à direita aparece à direita do centro', () => {
    const p = projectHotspot(30, 0, 0, 0, 72, 16 / 9);
    expect(p.visible).toBe(true);
    expect(p.x).toBeGreaterThan(50);
  });
});

describe('pickYawPitch', () => {
  it('centro da tela devolve a direção da câmera', () => {
    const r = pickYawPitch(0, 0, 45, 10, 72, 16 / 9);
    expect(r.yaw).toBeCloseTo(45, 4);
    expect(r.pitch).toBeCloseTo(10, 4);
  });
  it('é o inverso da projeção', () => {
    const p = projectHotspot(70, -12, 40, 5, 72, 4 / 3);
    const ndcX = (p.x / 100 - 0.5) * 2;
    const ndcY = (0.5 - p.y / 100) * 2;
    const back = pickYawPitch(ndcX, ndcY, 40, 5, 72, 4 / 3);
    expect(back.yaw).toBeCloseTo(70, 3);
    expect(back.pitch).toBeCloseTo(-12, 3);
  });
});
