import { describe, expect, it } from 'vitest';
import { demoTour } from './demo';
import {
  addHotspot,
  createRoom,
  createTour,
  duplicateTour,
  exportTour,
  importTour,
  removeRoom,
  upsertRoom,
} from './tour';

describe('operações de tour', () => {
  it('removeRoom apaga o cômodo e os hotspots que apontavam para ele', () => {
    const tour = demoTour();
    const next = removeRoom(tour, 'cozinha');
    expect(next.rooms.map((r) => r.id)).not.toContain('cozinha');
    const sala = next.rooms.find((r) => r.id === 'sala');
    expect(sala?.hotspots.map((h) => h.targetRoomId)).toEqual(['quarto']);
  });

  it('upsertRoom adiciona e depois atualiza sem duplicar', () => {
    let tour = createTour({ name: 'Casa' });
    const room = createRoom({ name: 'Sala', image: 'x.jpg' });
    tour = upsertRoom(tour, room);
    tour = upsertRoom(tour, { ...room, name: 'Sala de estar' });
    expect(tour.rooms).toHaveLength(1);
    expect(tour.rooms[0].name).toBe('Sala de estar');
  });

  it('addHotspot normaliza yaw e limita pitch', () => {
    const room = addHotspot(createRoom({ image: 'x.jpg' }), {
      targetRoomId: 'outro',
      yaw: 200,
      pitch: 120,
    });
    expect(room.hotspots[0].yaw).toBe(-160);
    expect(room.hotspots[0].pitch).toBe(85);
  });

  it('duplicateTour gera ids novos e remapeia hotspots', () => {
    const tour = demoTour();
    const copy = duplicateTour(tour);
    expect(copy.id).not.toBe(tour.id);
    expect(copy.name).toContain('(cópia)');
    const ids = new Set(copy.rooms.map((r) => r.id));
    for (const room of copy.rooms) {
      for (const h of room.hotspots) expect(ids.has(h.targetRoomId)).toBe(true);
    }
  });
});

describe('exportar / importar', () => {
  it('faz round-trip do tour demo', () => {
    const tour = demoTour();
    const imported = importTour(exportTour(tour));
    expect(imported.name).toBe(tour.name);
    expect(imported.rooms).toHaveLength(tour.rooms.length);
    expect(imported.rooms[0].hotspots).toHaveLength(2);
  });

  it('rejeita JSON inválido', () => {
    expect(() => importTour('não é json')).toThrow(/JSON/);
  });

  it('rejeita arquivo de outro formato', () => {
    expect(() => importTour(JSON.stringify({ format: 'outro', tour: {} }))).toThrow(
      /Vistora360/,
    );
  });

  it('descarta hotspots para cômodos inexistentes', () => {
    const tour = demoTour();
    tour.rooms[0].hotspots.push({
      id: 'x',
      targetRoomId: 'fantasma',
      yaw: 0,
      pitch: 0,
    });
    const imported = importTour(exportTour(tour));
    expect(imported.rooms[0].hotspots.map((h) => h.targetRoomId)).not.toContain('fantasma');
  });
});
