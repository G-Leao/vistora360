import { clamp, normalizeYaw } from './math';
import { TOUR_FORMAT, TOUR_FORMAT_VERSION } from './types';
import type { Hotspot, Room, Tour, TourFile } from './types';

export function newId(prefix = 'id'): string {
  const rand =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `${prefix}-${rand}`;
}

export function createRoom(partial: Partial<Room> = {}): Room {
  return {
    id: partial.id ?? newId('room'),
    name: partial.name ?? 'Novo cômodo',
    description: partial.description,
    image: partial.image ?? '',
    planX: clamp(partial.planX ?? 50, 0, 100),
    planY: clamp(partial.planY ?? 50, 0, 100),
    entryYaw: normalizeYaw(partial.entryYaw ?? 0),
    planAngle: partial.planAngle ?? 0,
    hotspots: partial.hotspots ?? [],
  };
}

export function createTour(partial: Partial<Tour> = {}): Tour {
  const now = Date.now();
  return {
    id: partial.id ?? newId('tour'),
    name: partial.name ?? 'Novo imóvel',
    description: partial.description,
    planImage: partial.planImage,
    rooms: partial.rooms ?? [],
    createdAt: partial.createdAt ?? now,
    updatedAt: partial.updatedAt ?? now,
  };
}

/** Remove um cômodo e todos os hotspots que apontavam para ele. */
export function removeRoom(tour: Tour, roomId: string): Tour {
  return {
    ...tour,
    rooms: tour.rooms
      .filter((r) => r.id !== roomId)
      .map((r) => ({ ...r, hotspots: r.hotspots.filter((h) => h.targetRoomId !== roomId) })),
    updatedAt: Date.now(),
  };
}

export function upsertRoom(tour: Tour, room: Room): Tour {
  const exists = tour.rooms.some((r) => r.id === room.id);
  return {
    ...tour,
    rooms: exists ? tour.rooms.map((r) => (r.id === room.id ? room : r)) : [...tour.rooms, room],
    updatedAt: Date.now(),
  };
}

export function addHotspot(room: Room, hotspot: Omit<Hotspot, 'id'>): Room {
  return {
    ...room,
    hotspots: [
      ...room.hotspots,
      {
        ...hotspot,
        id: newId('door'),
        yaw: normalizeYaw(hotspot.yaw),
        pitch: clamp(hotspot.pitch, -85, 85),
      },
    ],
  };
}

export function duplicateTour(tour: Tour): Tour {
  const roomIdMap = new Map<string, string>();
  const rooms = tour.rooms.map((r) => {
    const id = newId('room');
    roomIdMap.set(r.id, id);
    return { ...r, id, hotspots: r.hotspots.map((h) => ({ ...h, id: newId('door') })) };
  });
  for (const room of rooms) {
    room.hotspots = room.hotspots.map((h) => ({
      ...h,
      targetRoomId: roomIdMap.get(h.targetRoomId) ?? h.targetRoomId,
    }));
  }
  const now = Date.now();
  return {
    ...tour,
    id: newId('tour'),
    name: `${tour.name} (cópia)`,
    rooms,
    createdAt: now,
    updatedAt: now,
  };
}

export function exportTour(tour: Tour): string {
  const file: TourFile = {
    format: TOUR_FORMAT,
    version: TOUR_FORMAT_VERSION,
    exportedAt: new Date().toISOString(),
    tour,
  };
  return JSON.stringify(file, null, 2);
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function asNumber(v: unknown, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

const SAFE_IMAGE =
  /^(data:image\/(jpeg|png|webp|gif);base64,[a-zA-Z0-9+/=\s]+|https:\/\/[^\s"'<>]+|\/demo\/[a-z0-9-]+\.svg)$/;

export function isSafeTourImage(value: unknown): value is string {
  return typeof value === 'string' && (value === '' || SAFE_IMAGE.test(value));
}

function sanitizeRoom(raw: unknown): Room | null {
  if (!isRecord(raw)) return null;
  if (typeof raw.id !== 'string' || typeof raw.name !== 'string') return null;
  if (!isSafeTourImage(raw.image)) return null;
  const hotspots: Hotspot[] = Array.isArray(raw.hotspots)
    ? raw.hotspots
        .slice(0, 40)
        .filter(isRecord)
        .filter((h) => typeof h.targetRoomId === 'string')
        .map((h) => ({
          id: typeof h.id === 'string' ? h.id : newId('door'),
          targetRoomId: h.targetRoomId as string,
          yaw: normalizeYaw(asNumber(h.yaw, 0)),
          pitch: clamp(asNumber(h.pitch, -10), -85, 85),
          label: typeof h.label === 'string' ? h.label : undefined,
        }))
    : [];
  return createRoom({
    id: raw.id,
    name: raw.name.slice(0, 160),
    description: typeof raw.description === 'string' ? raw.description : undefined,
    image: raw.image,
    planX: asNumber(raw.planX, 50),
    planY: asNumber(raw.planY, 50),
    entryYaw: asNumber(raw.entryYaw, 0),
    planAngle: asNumber(raw.planAngle, 0),
    hotspots,
  });
}

/**
 * Valida e importa um tour exportado. Lança Error com mensagem amigável
 * se o arquivo não for um tour Vistora360 válido.
 */
export function importTour(json: string): Tour {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    throw new Error('O arquivo não é um JSON válido.');
  }
  if (!isRecord(parsed) || parsed.format !== TOUR_FORMAT || !isRecord(parsed.tour)) {
    throw new Error('Este arquivo não é um tour do Vistora360.');
  }
  const raw = parsed.tour;
  if (typeof raw.name !== 'string' || !Array.isArray(raw.rooms)) {
    throw new Error('O tour está incompleto (nome ou cômodos ausentes).');
  }
  const rooms = raw.rooms
    .slice(0, 60)
    .map(sanitizeRoom)
    .filter((r): r is Room => r !== null);
  if (rooms.length === 0) {
    throw new Error('O tour não tem nenhum cômodo válido.');
  }
  const validIds = new Set(rooms.map((r) => r.id));
  for (const room of rooms) {
    room.hotspots = room.hotspots.filter((h) => validIds.has(h.targetRoomId));
  }
  const now = Date.now();
  return createTour({
    name: raw.name.slice(0, 160),
    description: typeof raw.description === 'string' ? raw.description : undefined,
    planImage: isSafeTourImage(raw.planImage) && raw.planImage ? raw.planImage : undefined,
    rooms,
    createdAt: now,
    updatedAt: now,
  });
}
