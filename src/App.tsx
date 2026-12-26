import { useEffect, useRef, useState } from 'react';
import type { Tour } from './lib/types';
import { demoTour } from './lib/demo';
import { createTour, duplicateTour, exportTour, importTour } from './lib/tour';
import { loadTours, saveTours } from './lib/storage';
import { downloadTextFile, slugify } from './lib/image';
import Library from './components/Library';
import Viewer from './components/Viewer';
import Editor from './components/Editor';

type Screen =
  | { kind: 'library' }
  | { kind: 'viewer'; tourId: string }
  | { kind: 'editor'; tourId: string };

export default function App() {
  const [tours, setTours] = useState<Tour[]>(() => loadTours());
  const [screen, setScreen] = useState<Screen>({ kind: 'library' });
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (!saveTours(tours)) {
      notify('Armazenamento cheio: exporte um tour e apague fotos grandes.');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tours]);

  function notify(msg: string) {
    setToast(msg);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3600);
  }

  function upsert(tour: Tour) {
    setTours((prev) =>
      prev.some((t) => t.id === tour.id)
        ? prev.map((t) => (t.id === tour.id ? tour : t))
        : [tour, ...prev],
    );
  }

  function openDemo() {
    const demo = demoTour();
    upsert(demo);
    setScreen({ kind: 'viewer', tourId: demo.id });
  }

  function createNew() {
    const tour = createTour({ name: 'Novo imóvel' });
    upsert(tour);
    setScreen({ kind: 'editor', tourId: tour.id });
    notify('Envie a planta e a foto 360° do primeiro cômodo.');
  }

  async function handleImport(file: File) {
    try {
      const tour = importTour(await file.text());
      upsert(tour);
      notify(`Tour "${tour.name}" importado.`);
      setScreen({ kind: 'viewer', tourId: tour.id });
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Não foi possível importar o tour.');
    }
  }

  const current =
    screen.kind !== 'library' ? tours.find((t) => t.id === screen.tourId) : undefined;

  return (
    <>
      {screen.kind === 'library' || !current ? (
        <Library
          tours={tours}
          onOpen={(t) => setScreen({ kind: 'viewer', tourId: t.id })}
          onEdit={(t) => setScreen({ kind: 'editor', tourId: t.id })}
          onCreate={createNew}
          onDemo={openDemo}
          onImport={handleImport}
          onExport={(t) => {
            downloadTextFile(`${slugify(t.name)}.vistora360.json`, exportTour(t));
            notify('Tour exportado. Envie o arquivo para quem quiser visitar.');
          }}
          onDuplicate={(t) => {
            upsert(duplicateTour(t));
            notify('Tour duplicado.');
          }}
          onDelete={(t) => {
            setTours((prev) => prev.filter((x) => x.id !== t.id));
            notify(`"${t.name}" excluído.`);
          }}
        />
      ) : screen.kind === 'viewer' ? (
        <Viewer
          tour={current}
          onBack={() => setScreen({ kind: 'library' })}
          onEdit={() => setScreen({ kind: 'editor', tourId: current.id })}
        />
      ) : (
        <Editor
          tour={current}
          onChange={upsert}
          onBack={() => setScreen({ kind: 'library' })}
          onPreview={() => setScreen({ kind: 'viewer', tourId: current.id })}
          notify={notify}
        />
      )}
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </>
  );
}
