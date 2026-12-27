import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  DoorOpen,
  Expand,
  Map as MapIcon,
  Pause,
  Pencil,
  Play,
  X,
} from 'lucide-react';
import type { Tour } from '../lib/types';
import { projectHotspot } from '../lib/math';
import Panorama, { type CameraState } from './Panorama';
import PlanView from './PlanView';

interface Props {
  tour: Tour;
  onBack?: () => void;
  onEdit?: () => void;
  /** Dentro da página pública (não tela cheia fixa). */
  embedded?: boolean;
  /** Avisa quando o visitante entra em outro cômodo (métricas da Fase 4). */
  onRoomChange?: (room: { id: string; name: string }) => void;
}

export default function Viewer({ tour, onBack, onEdit, embedded, onRoomChange }: Props) {
  const [roomId, setRoomId] = useState(tour.rooms[0]?.id ?? '');
  const room = tour.rooms.find((r) => r.id === roomId) ?? tour.rooms[0];
  const [camera, setCamera] = useState<CameraState>({
    yaw: room?.entryYaw ?? 0,
    pitch: 0,
    fov: 72,
  });
  const [autoRotate, setAutoRotate] = useState(false);
  const [planOpen, setPlanOpen] = useState(false);
  const [fading, setFading] = useState(false);
  const stageRef = useRef<HTMLDivElement>(null);
  const [aspect, setAspect] = useState(16 / 9);

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() =>
      setAspect(el.clientWidth / Math.max(1, el.clientHeight)),
    );
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  function goTo(nextId: string) {
    const next = tour.rooms.find((r) => r.id === nextId);
    if (!next || next.id === roomId) return;
    setFading(true);
    setTimeout(() => {
      setRoomId(next.id);
      onRoomChange?.({ id: next.id, name: next.name });
      setCamera({ yaw: next.entryYaw, pitch: 0, fov: 72 });
      setPlanOpen(false);
      setFading(false);
    }, 320);
  }

  const hotspots = useMemo(() => {
    if (!room) return [];
    return room.hotspots.map((h) => ({
      hotspot: h,
      target: tour.rooms.find((r) => r.id === h.targetRoomId),
      point: projectHotspot(h.yaw, h.pitch, camera.yaw, camera.pitch, camera.fov, aspect),
    }));
  }, [room, tour.rooms, camera, aspect]);

  if (!room) {
    return (
      <div className="empty-screen">
        <p>Este tour ainda não tem cômodos.</p>
        {onEdit && (
          <button className="btn primary" onClick={onEdit}>
            <Pencil size={18} /> Abrir editor
          </button>
        )}
        {onBack && (
          <button className="btn ghost" onClick={onBack}>
            <ArrowLeft size={18} /> Voltar
          </button>
        )}
      </div>
    );
  }

  return (
    <div className={`viewer${embedded ? ' embedded' : ''}`} ref={stageRef}>
      <Panorama
        image={room.image}
        camera={camera}
        onCameraChange={setCamera}
        autoRotate={autoRotate}
      />
      <div className="vignette" />
      <div className={`fade${fading ? ' on' : ''}`} />

      <div className="hotspots">
        {hotspots.map(({ hotspot, target, point }) =>
          target && point.visible ? (
            <button
              key={hotspot.id}
              type="button"
              className="hotspot"
              style={{ left: `${point.x}%`, top: `${point.y}%` }}
              onClick={() => goTo(target.id)}
              aria-label={`Ir para ${target.name}`}
            >
              <span className="hotspot-ring">
                <DoorOpen size={20} />
              </span>
              <span className="hotspot-label">{hotspot.label ?? target.name}</span>
            </button>
          ) : null,
        )}
      </div>

      <header className="viewer-header">
        {onBack && (
          <button className="icon-btn" onClick={onBack} aria-label="Voltar para a biblioteca">
            <ArrowLeft size={20} />
          </button>
        )}
        <div className="viewer-title">
          <strong>{tour.name}</strong>
          <span>
            {room.name}
            {room.description ? ` · ${room.description}` : ''}
          </span>
        </div>
        {onEdit && (
          <button className="icon-btn" onClick={onEdit} aria-label="Editar tour">
            <Pencil size={19} />
          </button>
        )}
      </header>

      <div className="viewer-controls">
        <button
          className="icon-btn"
          onClick={() => setAutoRotate((v) => !v)}
          aria-label={autoRotate ? 'Pausar rotação automática' : 'Rotação automática'}
        >
          {autoRotate ? <Pause size={19} /> : <Play size={19} />}
        </button>
        <button
          className="icon-btn"
          onClick={() => stageRef.current?.requestFullscreen?.().catch(() => {})}
          aria-label="Tela cheia"
        >
          <Expand size={19} />
        </button>
        <button
          className="icon-btn"
          onClick={() => setPlanOpen(true)}
          aria-label="Abrir planta baixa"
        >
          <MapIcon size={19} />
        </button>
      </div>

      <div className="minimap">
        <PlanView
          tour={tour}
          currentRoomId={room.id}
          camYaw={camera.yaw}
          onSelectRoom={goTo}
          compact
        />
      </div>

      <nav className="room-strip" aria-label="Cômodos">
        {tour.rooms.map((r) => (
          <button
            key={r.id}
            type="button"
            className={`room-chip${r.id === room.id ? ' active' : ''}`}
            onClick={() => goTo(r.id)}
          >
            <img src={r.image} alt="" />
            <span>{r.name}</span>
          </button>
        ))}
      </nav>

      {planOpen && (
        <div className="sheet-backdrop" onClick={() => setPlanOpen(false)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-head">
              <div>
                <strong>{tour.name}</strong>
                {tour.description && <span>{tour.description}</span>}
              </div>
              <button className="icon-btn dark" onClick={() => setPlanOpen(false)} aria-label="Fechar planta">
                <X size={20} />
              </button>
            </div>
            <PlanView
              tour={tour}
              currentRoomId={room.id}
              camYaw={camera.yaw}
              onSelectRoom={goTo}
            />
            <p className="sheet-hint">Toque num marcador para ir ao cômodo.</p>
          </div>
        </div>
      )}
    </div>
  );
}
