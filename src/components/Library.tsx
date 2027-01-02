import { useRef } from 'react';
import {
  Copy,
  Download,
  Home,
  Pencil,
  Play,
  Plus,
  Sparkles,
  Building2,
  Trash2,
  Upload,
} from 'lucide-react';
import type { Tour } from '../lib/types';

interface Props {
  tours: Tour[];
  onOpen: (tour: Tour) => void;
  onEdit: (tour: Tour) => void;
  onCreate: () => void;
  onDemo: () => void;
  onImport: (file: File) => void;
  onExport: (tour: Tour) => void;
  onDuplicate: (tour: Tour) => void;
  onDelete: (tour: Tour) => void;
  onPanel: () => void;
}

export default function Library({
  tours,
  onOpen,
  onEdit,
  onCreate,
  onDemo,
  onImport,
  onExport,
  onDuplicate,
  onDelete,
  onPanel,
}: Props) {
  const importInput = useRef<HTMLInputElement>(null);

  return (
    <div className="library">
      <header className="library-hero">
        <div className="brand">
          <span className="brand-mark">
            <Home size={22} />
          </span>
          <div>
            <h1>Vistora360</h1>
            <p>Visitas virtuais 360° a partir da planta baixa</p>
          </div>
        </div>
        <div className="hero-actions">
          <button className="btn primary" onClick={onDemo}>
            <Sparkles size={18} /> Visitar casa demo
          </button>
          <button className="btn" onClick={onCreate}>
            <Plus size={18} /> Novo imóvel
          </button>
          <button className="btn" onClick={onPanel}>
            <Building2 size={18} /> Painel da imobiliária
          </button>
          <button className="btn ghost" onClick={() => importInput.current?.click()}>
            <Upload size={18} /> Importar tour
          </button>
          <input
            ref={importInput}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onImport(file);
              e.target.value = '';
            }}
          />
        </div>
      </header>

      <main className="library-main">
        <h2>Meus imóveis</h2>
        {tours.length === 0 ? (
          <div className="empty-card">
            <p>
              Nenhum imóvel ainda. Comece pela casa demo, crie um imóvel com a planta e as
              fotos 360° dos cômodos, ou importe um tour exportado.
            </p>
          </div>
        ) : (
          <div className="tour-grid">
            {tours.map((tour) => (
              <article key={tour.id} className="tour-card">
                <button
                  type="button"
                  className="tour-cover"
                  onClick={() => onOpen(tour)}
                  aria-label={`Visitar ${tour.name}`}
                >
                  {tour.rooms[0]?.image ? (
                    <img src={tour.rooms[0].image} alt="" />
                  ) : (
                    <span className="tour-cover-empty">
                      <Home size={34} />
                    </span>
                  )}
                  <span className="tour-play">
                    <Play size={20} />
                  </span>
                </button>
                <div className="tour-info">
                  <strong>{tour.name}</strong>
                  <span>
                    {tour.description ??
                      `${tour.rooms.length} cômodo${tour.rooms.length === 1 ? '' : 's'}`}
                  </span>
                  <small>
                    {tour.rooms.length} cômodo{tour.rooms.length === 1 ? '' : 's'} · atualizado{' '}
                    {new Date(tour.updatedAt).toLocaleDateString('pt-BR')}
                  </small>
                </div>
                <div className="tour-actions">
                  <button className="btn small" onClick={() => onEdit(tour)}>
                    <Pencil size={15} /> Editar
                  </button>
                  <button className="btn small" onClick={() => onExport(tour)}>
                    <Download size={15} /> Exportar
                  </button>
                  <button
                    className="icon-btn dark"
                    onClick={() => onDuplicate(tour)}
                    aria-label={`Duplicar ${tour.name}`}
                  >
                    <Copy size={16} />
                  </button>
                  <button
                    className="icon-btn dark danger"
                    onClick={() => onDelete(tour)}
                    aria-label={`Excluir ${tour.name}`}
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </main>

      <footer className="library-footer">
        Vistora360 · seus tours ficam salvos neste aparelho · <a href="/privacidade">Privacidade</a>{' '}
        · <a href="/termos">Termos</a>
      </footer>
    </div>
  );
}
