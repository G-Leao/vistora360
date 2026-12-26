import { useRef, useState } from 'react';
import {
  ArrowLeft,
  Compass,
  DoorOpen,
  Eye,
  ImagePlus,
  Map as MapIcon,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type { Room, Tour } from '../lib/types';
import { addHotspot, createRoom, removeRoom, upsertRoom } from '../lib/tour';
import { readImageFile } from '../lib/image';
import Panorama, { type CameraState } from './Panorama';
import PlanView from './PlanView';

interface Props {
  tour: Tour;
  onChange: (tour: Tour) => void;
  onBack: () => void;
  onPreview: () => void;
  notify: (msg: string) => void;
}

export default function Editor({ tour, onChange, onBack, onPreview, notify }: Props) {
  const [selectedId, setSelectedId] = useState(tour.rooms[0]?.id ?? '');
  const room = tour.rooms.find((r) => r.id === selectedId) ?? tour.rooms[0];
  const [camera, setCamera] = useState<CameraState>({
    yaw: room?.entryYaw ?? 0,
    pitch: 0,
    fov: 72,
  });
  const [placingTo, setPlacingTo] = useState<string | null>(null);
  const planInput = useRef<HTMLInputElement>(null);
  const roomInput = useRef<HTMLInputElement>(null);
  const newRoomInput = useRef<HTMLInputElement>(null);

  function patchTour(patch: Partial<Tour>) {
    onChange({ ...tour, ...patch, updatedAt: Date.now() });
  }
  function patchRoom(patch: Partial<Room>) {
    if (!room) return;
    onChange(upsertRoom(tour, { ...room, ...patch }));
  }
  function selectRoom(id: string) {
    const next = tour.rooms.find((r) => r.id === id);
    setSelectedId(id);
    setPlacingTo(null);
    if (next) setCamera({ yaw: next.entryYaw, pitch: 0, fov: 72 });
  }

  async function handlePlanFile(file: File | undefined) {
    if (!file) return;
    try {
      patchTour({ planImage: await readImageFile(file, 1600) });
      notify('Planta baixa atualizada. Arraste os marcadores para o lugar certo.');
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Falha ao ler a planta.');
    }
  }

  async function handleRoomPhoto(file: File | undefined) {
    if (!file || !room) return;
    try {
      patchRoom({ image: await readImageFile(file, 4096) });
      notify(`Foto de ${room.name} atualizada.`);
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Falha ao ler a foto.');
    }
  }

  async function handleNewRoom(file: File | undefined) {
    if (!file) return;
    try {
      const image = await readImageFile(file, 4096);
      const created = createRoom({
        name: `Cômodo ${tour.rooms.length + 1}`,
        image,
        planX: 20 + (tour.rooms.length % 4) * 20,
        planY: 30 + Math.floor(tour.rooms.length / 4) * 25,
      });
      onChange(upsertRoom(tour, created));
      setSelectedId(created.id);
      setCamera({ yaw: 0, pitch: 0, fov: 72 });
      notify('Cômodo criado. Renomeie e posicione o marcador na planta.');
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Falha ao ler a foto.');
    }
  }

  function handlePick(yaw: number, pitch: number) {
    if (!placingTo || !room) return;
    const target = tour.rooms.find((r) => r.id === placingTo);
    onChange(upsertRoom(tour, addHotspot(room, { targetRoomId: placingTo, yaw, pitch })));
    setPlacingTo(null);
    notify(`Porta para ${target?.name ?? 'cômodo'} criada.`);
  }

  return (
    <div className="editor">
      <header className="editor-header">
        <button className="icon-btn dark" onClick={onBack} aria-label="Voltar">
          <ArrowLeft size={20} />
        </button>
        <div className="editor-title">
          <strong>Editar tour</strong>
          <span>As alterações salvam automaticamente neste aparelho</span>
        </div>
        <button className="btn primary" onClick={onPreview}>
          <Eye size={18} /> Visitar
        </button>
      </header>

      <div className="editor-body">
        <section className="editor-stage">
          {room ? (
            <>
              <Panorama
                image={room.image}
                camera={camera}
                onCameraChange={setCamera}
                onPick={placingTo ? handlePick : undefined}
              />
              {placingTo && (
                <div className="placing-banner">
                  <DoorOpen size={18} />
                  Toque no ponto da foto onde fica a passagem para{' '}
                  {tour.rooms.find((r) => r.id === placingTo)?.name}
                  <button className="icon-btn" onClick={() => setPlacingTo(null)} aria-label="Cancelar">
                    <X size={18} />
                  </button>
                </div>
              )}
              <div className="editor-stage-label">{room.name}</div>
            </>
          ) : (
            <div className="empty-stage">
              <p>Adicione a foto 360° do primeiro cômodo para começar.</p>
            </div>
          )}
        </section>

        <aside className="editor-panel">
          <label className="field">
            <span>Nome do imóvel</span>
            <input
              value={tour.name}
              onChange={(e) => patchTour({ name: e.target.value })}
              placeholder="Ex.: Apartamento Aurora"
            />
          </label>
          <label className="field">
            <span>Descrição</span>
            <input
              value={tour.description ?? ''}
              onChange={(e) => patchTour({ description: e.target.value })}
              placeholder="Ex.: 65 m² · 1 suíte · varanda"
            />
          </label>

          <div className="panel-block">
            <div className="panel-head">
              <strong>
                <MapIcon size={17} /> Planta baixa
              </strong>
              <button className="btn small" onClick={() => planInput.current?.click()}>
                <ImagePlus size={16} /> {tour.planImage ? 'Trocar' : 'Enviar planta'}
              </button>
            </div>
            <PlanView
              tour={tour}
              currentRoomId={room?.id ?? ''}
              camYaw={camera.yaw}
              onSelectRoom={selectRoom}
              editable
              onMoveRoom={(id, x, y) => {
                const target = tour.rooms.find((r) => r.id === id);
                if (target) onChange(upsertRoom(tour, { ...target, planX: x, planY: y }));
              }}
            />
            <p className="hint">Arraste os marcadores para posicionar cada cômodo na planta.</p>
            <input
              ref={planInput}
              type="file"
              accept="image/*"
              hidden
              onChange={(e) => handlePlanFile(e.target.files?.[0])}
            />
          </div>

          <div className="panel-block">
            <div className="panel-head">
              <strong>Cômodos</strong>
              <button className="btn small" onClick={() => newRoomInput.current?.click()}>
                <Plus size={16} /> Novo cômodo
              </button>
            </div>
            <div className="room-list">
              {tour.rooms.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  className={`room-row${r.id === room?.id ? ' active' : ''}`}
                  onClick={() => selectRoom(r.id)}
                >
                  <img src={r.image} alt="" />
                  <span>{r.name}</span>
                  <small>
                    {r.hotspots.length} porta{r.hotspots.length === 1 ? '' : 's'}
                  </small>
                </button>
              ))}
              {tour.rooms.length === 0 && <p className="hint">Nenhum cômodo ainda.</p>}
            </div>
            <input
              ref={newRoomInput}
              type="file"
              accept="image/*"
              hidden
              onChange={(e) => handleNewRoom(e.target.files?.[0])}
            />
          </div>

          {room && (
            <div className="panel-block">
              <strong>{room.name}</strong>
              <label className="field">
                <span>Nome do cômodo</span>
                <input value={room.name} onChange={(e) => patchRoom({ name: e.target.value })} />
              </label>
              <label className="field">
                <span>Descrição</span>
                <input
                  value={room.description ?? ''}
                  onChange={(e) => patchRoom({ description: e.target.value })}
                  placeholder="Ex.: integrada com varanda"
                />
              </label>
              <div className="btn-row">
                <button className="btn small" onClick={() => roomInput.current?.click()}>
                  <ImagePlus size={16} /> Trocar foto 360°
                </button>
                <button
                  className="btn small"
                  onClick={() => {
                    patchRoom({ entryYaw: Math.round(camera.yaw) });
                    notify('Vista inicial definida para esta direção.');
                  }}
                >
                  <Compass size={16} /> Vista inicial aqui
                </button>
                <button
                  className="btn small danger"
                  onClick={() => {
                    const next = removeRoom(tour, room.id);
                    onChange(next);
                    setSelectedId(next.rooms[0]?.id ?? '');
                    notify(`${room.name} removido.`);
                  }}
                >
                  <Trash2 size={16} /> Excluir cômodo
                </button>
              </div>
              <input
                ref={roomInput}
                type="file"
                accept="image/*"
                hidden
                onChange={(e) => handleRoomPhoto(e.target.files?.[0])}
              />

              <div className="panel-head" style={{ marginTop: 14 }}>
                <strong>
                  <DoorOpen size={17} /> Portas deste cômodo
                </strong>
              </div>
              {room.hotspots.map((h) => (
                <div key={h.id} className="hotspot-row">
                  <span>
                    Para {tour.rooms.find((r) => r.id === h.targetRoomId)?.name ?? '—'}
                  </span>
                  <button
                    className="icon-btn dark"
                    aria-label="Excluir porta"
                    onClick={() =>
                      patchRoom({ hotspots: room.hotspots.filter((x) => x.id !== h.id) })
                    }
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              ))}
              {tour.rooms
                .filter((r) => r.id !== room.id)
                .map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    className={`btn small block${placingTo === r.id ? ' primary' : ''}`}
                    onClick={() => setPlacingTo(placingTo === r.id ? null : r.id)}
                  >
                    <Plus size={16} /> Criar porta para {r.name}
                  </button>
                ))}
              {tour.rooms.length < 2 && (
                <p className="hint">Adicione outro cômodo para criar portas entre eles.</p>
              )}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
