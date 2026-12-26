import { useRef } from 'react';
import type { Tour } from '../lib/types';
import { clamp } from '../lib/math';

interface Props {
  tour: Tour;
  currentRoomId: string;
  /** Direção da câmera, para desenhar o cone de visão. */
  camYaw: number;
  onSelectRoom: (roomId: string) => void;
  /** No editor, os marcadores podem ser arrastados sobre a planta. */
  editable?: boolean;
  onMoveRoom?: (roomId: string, x: number, y: number) => void;
  compact?: boolean;
}

/** Planta baixa interativa: imagem enviada ou planta desenhada, com marcadores. */
export default function PlanView({
  tour,
  currentRoomId,
  camYaw,
  onSelectRoom,
  editable,
  onMoveRoom,
  compact,
}: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const dragId = useRef<string | null>(null);

  function posFromEvent(e: React.PointerEvent): { x: number; y: number } {
    const rect = ref.current!.getBoundingClientRect();
    return {
      x: clamp(((e.clientX - rect.left) / rect.width) * 100, 2, 98),
      y: clamp(((e.clientY - rect.top) / rect.height) * 100, 2, 98),
    };
  }

  return (
    <div
      ref={ref}
      className={`plan${compact ? ' plan-compact' : ''}`}
      onPointerMove={(e) => {
        if (editable && dragId.current && onMoveRoom) {
          const p = posFromEvent(e);
          onMoveRoom(dragId.current, p.x, p.y);
        }
      }}
      onPointerUp={() => (dragId.current = null)}
      onPointerLeave={() => (dragId.current = null)}
    >
      {tour.planImage ? (
        <img className="plan-img" src={tour.planImage} alt={`Planta baixa de ${tour.name}`} />
      ) : (
        <svg className="plan-drawn" viewBox="0 0 400 300" preserveAspectRatio="none" aria-hidden>
          <rect width="400" height="300" fill="#e9e2d2" />
          <g stroke="#c9bda3" strokeWidth="1">
            {Array.from({ length: 9 }, (_, i) => (
              <line key={`v${i}`} x1={40 * (i + 1)} y1="0" x2={40 * (i + 1)} y2="300" />
            ))}
            {Array.from({ length: 6 }, (_, i) => (
              <line key={`h${i}`} x1="0" y1={40 * (i + 1)} x2="400" y2={40 * (i + 1)} />
            ))}
          </g>
          <rect x="14" y="12" width="372" height="276" fill="none" stroke="#8a7a5f" strokeWidth="5" />
          <line x1="200" y1="12" x2="200" y2="288" stroke="#8a7a5f" strokeWidth="3" />
          <line x1="14" y1="150" x2="386" y2="150" stroke="#8a7a5f" strokeWidth="3" />
        </svg>
      )}

      {tour.rooms.map((room) => {
        const active = room.id === currentRoomId;
        const coneAngle = room.planAngle + camYaw;
        return (
          <button
            key={room.id}
            type="button"
            className={`plan-marker${active ? ' active' : ''}${editable ? ' editable' : ''}`}
            style={{ left: `${room.planX}%`, top: `${room.planY}%` }}
            aria-label={`Ir para ${room.name}`}
            onClick={() => onSelectRoom(room.id)}
            onPointerDown={(e) => {
              if (editable) {
                dragId.current = room.id;
                (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
              }
            }}
          >
            {active && (
              <span
                className="plan-cone"
                style={{ transform: `translate(-50%, -100%) rotate(${coneAngle}deg)` }}
              />
            )}
            <span className="plan-dot" />
            {!compact && <span className="plan-label">{room.name}</span>}
          </button>
        );
      })}
    </div>
  );
}
