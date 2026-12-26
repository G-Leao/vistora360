import type { Tour } from './types';

/** Casa de demonstração: Apartamento Aurora (panoramas gerados para o protótipo). */
export function demoTour(): Tour {
  const now = Date.now();
  return {
    id: 'tour-demo-aurora',
    name: 'Apartamento Aurora',
    description: '65 m² · 1 suíte · sala integrada com varanda',
    createdAt: now,
    updatedAt: now,
    rooms: [
      {
        id: 'sala',
        name: 'Sala de estar',
        description: 'Integrada com jantar e varanda',
        image: '/demo/sala.svg',
        planX: 27,
        planY: 69,
        entryYaw: -14,
        planAngle: 180,
        hotspots: [
          { id: 'sala-cozinha', targetRoomId: 'cozinha', yaw: 126, pitch: -11 },
          { id: 'sala-quarto', targetRoomId: 'quarto', yaw: -166, pitch: -11 },
        ],
      },
      {
        id: 'cozinha',
        name: 'Cozinha',
        description: 'Ilha com bancada e armários sob medida',
        image: '/demo/cozinha.svg',
        planX: 74,
        planY: 69,
        entryYaw: 0,
        planAngle: 180,
        hotspots: [{ id: 'cozinha-sala', targetRoomId: 'sala', yaw: 124, pitch: -11 }],
      },
      {
        id: 'quarto',
        name: 'Quarto',
        description: 'Suíte com closet e home office',
        image: '/demo/quarto.svg',
        planX: 27,
        planY: 27,
        entryYaw: -32,
        planAngle: 0,
        hotspots: [
          { id: 'quarto-banheiro', targetRoomId: 'banheiro', yaw: -26, pitch: -11 },
          { id: 'quarto-sala', targetRoomId: 'sala', yaw: 168, pitch: -11 },
        ],
      },
      {
        id: 'banheiro',
        name: 'Banheiro',
        description: 'Box de vidro e bancada suspensa',
        image: '/demo/banheiro.svg',
        planX: 74,
        planY: 27,
        entryYaw: 0,
        planAngle: 0,
        hotspots: [{ id: 'banheiro-quarto', targetRoomId: 'quarto', yaw: 162, pitch: -11 }],
      },
    ],
  };
}
