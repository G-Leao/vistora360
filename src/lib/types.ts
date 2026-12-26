/** Modelo de dados do Vistora360. Um tour é um imóvel visitável. */

export interface Hotspot {
  id: string;
  /** Cômodo de destino ao tocar no hotspot. */
  targetRoomId: string;
  /** Direção do hotspot no panorama, em graus (-180..180). */
  yaw: number;
  /** Altura do hotspot no panorama, em graus (-90..90). */
  pitch: number;
  label?: string;
}

export interface Room {
  id: string;
  name: string;
  description?: string;
  /** Foto 360° equiretangular: URL ou data URL. */
  image: string;
  /** Posição do marcador na planta, em % (0..100). */
  planX: number;
  planY: number;
  /** Direção inicial da câmera ao entrar no cômodo, em graus. */
  entryYaw: number;
  /** Rotação do cone de visão no minimapa, em graus. */
  planAngle: number;
  hotspots: Hotspot[];
}

export interface Tour {
  id: string;
  name: string;
  description?: string;
  /** Planta baixa enviada pelo usuário (data URL). Sem ela, usa a planta desenhada. */
  planImage?: string;
  rooms: Room[];
  createdAt: number;
  updatedAt: number;
}

export const TOUR_FORMAT = 'vistora360-tour';
export const TOUR_FORMAT_VERSION = 1;

export interface TourFile {
  format: typeof TOUR_FORMAT;
  version: number;
  exportedAt: string;
  tour: Tour;
}
