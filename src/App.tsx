import { useEffect, useRef, useState } from 'react';
import type { Tour } from './lib/types';
import { demoTour } from './lib/demo';
import { createTour, duplicateTour, exportTour, importTour } from './lib/tour';
import { loadTours, saveTours } from './lib/storage';
import { downloadTextFile, slugify } from './lib/image';
import {
  api,
  loadSession,
  saveSession,
  type ApiProperty,
  type BillingInfo,
  type LeadInfo,
  type LeadStatus,
  type MetricsInfo,
  type MetricsPeriod,
  type Session,
} from './lib/api';
import Library from './components/Library';
import Panel from './components/Panel';
import Viewer from './components/Viewer';
import Editor from './components/Editor';
import PublicTour from './components/PublicTour';
import Legal from './components/Legal';

type Screen =
  | { kind: 'public'; slug: string }
  | { kind: 'legal'; page: 'privacidade' | 'termos' }
  | { kind: 'library' }
  | { kind: 'panel' }
  | { kind: 'viewer'; tourId: string; source: 'local' | 'panel' }
  | { kind: 'editor'; tourId: string; source: 'local' | 'panel' };

export default function App() {
  const [tours, setTours] = useState<Tour[]>(() => loadTours());
  const [screen, setScreen] = useState<Screen>(() => {
    const match = window.location.pathname.match(/^\/tour\/([^/]+)\/?$/);
    if (match) return { kind: 'public', slug: decodeURIComponent(match[1]) };
    if (window.location.pathname === '/privacidade') return { kind: 'legal', page: 'privacidade' };
    if (window.location.pathname === '/termos') return { kind: 'legal', page: 'termos' };
    return { kind: 'library' };
  });
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);
  const [session, setSession] = useState<Session | null>(() => loadSession());
  const [properties, setProperties] = useState<ApiProperty[]>([]);
  const [panelLoading, setPanelLoading] = useState(false);
  const [panelTour, setPanelTour] = useState<Tour | null>(null);
  const [billing, setBilling] = useState<BillingInfo | null>(null);
  const [metrics, setMetrics] = useState<MetricsInfo | null>(null);
  const [metricsPeriod, setMetricsPeriod] = useState<MetricsPeriod>('30d');
  const [leads, setLeads] = useState<LeadInfo[]>([]);
  const syncTimer = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (!saveTours(tours)) {
      notify('Armazenamento cheio: exporte um tour e apague fotos grandes.');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tours]);

  useEffect(() => {
    if (!session || screen.kind === 'public') {
      if (!session) setProperties([]);
      return;
    }
    let cancelled = false;
    setPanelLoading(true);
    api
      .getBilling(session.token)
      .then((info) => {
        if (!cancelled) setBilling(info);
      })
      .catch(() => {
        if (!cancelled) setBilling(null);
      });
    api
      .getMetrics(session.token, metricsPeriod)
      .then((info) => {
        if (!cancelled) setMetrics(info);
      })
      .catch(() => {
        if (!cancelled) setMetrics(null);
      });
    api
      .listLeads(session.token)
      .then((list) => {
        if (!cancelled) setLeads(list);
      })
      .catch(() => {
        if (!cancelled) setLeads([]);
      });
    api
      .listProperties(session.token)
      .then((list) => {
        if (!cancelled) setProperties(list);
      })
      .catch((e: unknown) => {
        if (!cancelled) notify(e instanceof Error ? e.message : 'Erro ao carregar imóveis.');
      })
      .finally(() => {
        if (!cancelled) setPanelLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session]);

  function notify(msg: string) {
    setToast(msg);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3600);
  }

  function upsertLocal(tour: Tour) {
    setTours((prev) =>
      prev.some((t) => t.id === tour.id)
        ? prev.map((t) => (t.id === tour.id ? tour : t))
        : [tour, ...prev],
    );
  }

  function upsert(tour: Tour) {
    if (panelTour && tour.id === panelTour.id && session) {
      setPanelTour(tour);
      setProperties((prev) =>
        prev.map((p) =>
          p.id === tour.id
            ? { ...p, name: tour.name, description: tour.description ?? null, tour }
            : p,
        ),
      );
      window.clearTimeout(syncTimer.current);
      const token = session.token;
      syncTimer.current = window.setTimeout(() => {
        api.updateProperty(token, tour.id, tour).catch((e: unknown) => {
          notify(e instanceof Error ? e.message : 'Não foi possível salvar na conta.');
        });
      }, 900);
      return;
    }
    upsertLocal(tour);
  }

  function openDemo() {
    const demo = demoTour();
    setPanelTour(null);
    upsertLocal(demo);
    setScreen({ kind: 'viewer', tourId: demo.id, source: 'local' });
  }

  function createNew() {
    const tour = createTour({ name: 'Novo imóvel' });
    setPanelTour(null);
    upsertLocal(tour);
    setScreen({ kind: 'editor', tourId: tour.id, source: 'local' });
    notify('Envie a planta e a foto 360° do primeiro cômodo.');
  }

  async function handleImport(file: File) {
    try {
      const tour = importTour(await file.text());
      setPanelTour(null);
      upsertLocal(tour);
      notify(`Tour "${tour.name}" importado.`);
      setScreen({ kind: 'viewer', tourId: tour.id, source: 'local' });
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Não foi possível importar o tour.');
    }
  }

  async function handleLogin(email: string, password: string) {
    const next = await api.login({ email, password });
    saveSession(next);
    setSession(next);
    notify(`Bem-vindo ao painel${next.agency ? ` da ${next.agency.name}` : ''}.`);
  }

  async function handleRegister(input: {
    agencyName: string;
    name: string;
    email: string;
    password: string;
  }) {
    const next = await api.register(input);
    saveSession(next);
    setSession(next);
    notify(`Conta criada para a ${input.agencyName}. Cadastre o primeiro imóvel.`);
  }

  function handleLogout() {
    saveSession(null);
    setSession(null);
    setBilling(null);
    setMetrics(null);
    setLeads([]);
    setPanelTour(null);
    setScreen({ kind: 'library' });
  }

  async function createProperty() {
    if (!session) return;
    try {
      const tour = createTour({ name: 'Novo imóvel' });
      const property = await api.createProperty(session.token, tour);
      const saved: Tour = { ...tour, id: property.id };
      setProperties((prev) => [{ ...property, tour: saved }, ...prev]);
      setPanelTour(saved);
      setScreen({ kind: 'editor', tourId: saved.id, source: 'panel' });
      notify('Imóvel cadastrado. Envie a planta e a foto 360° do primeiro cômodo.');
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Não foi possível cadastrar o imóvel.');
    }
  }

  function openProperty(tour: Tour, kind: 'viewer' | 'editor') {
    const property = properties.find((p) => p.tour === tour || p.id === tour.id);
    const normalized: Tour = property ? { ...tour, id: property.id } : tour;
    setPanelTour(normalized);
    setScreen({ kind, tourId: normalized.id, source: 'panel' });
  }

  async function deleteProperty(property: ApiProperty) {
    if (!session) return;
    try {
      await api.deleteProperty(session.token, property.id);
      setProperties((prev) => prev.filter((p) => p.id !== property.id));
      void api.getMetrics(session.token, metricsPeriod).then(setMetrics).catch(() => undefined);
      void api.listLeads(session.token).then(setLeads).catch(() => undefined);
      notify(`"${property.name}" excluído da conta.`);
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Não foi possível excluir o imóvel.');
    }
  }

  async function togglePublish(property: ApiProperty) {
    if (!session) return;
    const publish = property.status !== 'published';
    try {
      const updated = await api.setPublished(session.token, property.id, publish);
      setProperties((prev) => prev.map((p) => (p.id === property.id ? updated : p)));
      notify(
        publish
          ? `Tour publicado: /tour/${updated.slug} — copie o link e cole no anúncio.`
          : `"${property.name}" despublicado. O link público saiu do ar.`,
      );
      void api.getBilling(session.token).then(setBilling).catch(() => undefined);
      void api.getMetrics(session.token, metricsPeriod).then(setMetrics).catch(() => undefined);
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Não foi possível publicar o tour.');
    }
  }

  async function handleCheckout(planId: string) {
    if (!session) return;
    const result = await api.checkout(session.token, planId);
    if (result.checkoutUrl) {
      // Só segue para checkout HTTPS do Mercado Pago; outro destino é recusado.
      let allowed = false;
      try {
        const url = new URL(result.checkoutUrl);
        allowed =
          url.protocol === 'https:' &&
          (url.hostname === 'mercadopago.com.br' ||
            url.hostname.endsWith('.mercadopago.com.br') ||
            url.hostname === 'mercadopago.com' ||
            url.hostname.endsWith('.mercadopago.com'));
      } catch {
        allowed = false;
      }
      if (!allowed) {
        notify('Link de checkout inválido. Nada foi cobrado.');
        return;
      }
      window.location.href = result.checkoutUrl;
      return;
    }
    notify(result.message);
  }

  async function handleCancelSubscription() {
    if (!session) return;
    const result = await api.cancelSubscription(session.token);
    notify(result.message);
    void api.getBilling(session.token).then(setBilling).catch(() => undefined);
  }

  async function handleLeadStatus(lead: LeadInfo, status: LeadStatus) {
    if (!session) return;
    const updated = await api.updateLeadStatus(session.token, lead.id, status);
    setLeads((prev) => prev.map((l) => (l.id === lead.id ? updated : l)));
    notify(
      status === 'contacted'
        ? `${lead.name} marcado como contatado.`
        : status === 'archived'
          ? `Lead de ${lead.name} arquivado.`
          : `Lead de ${lead.name} reaberto.`,
    );
  }

  async function handleDeleteLead(lead: LeadInfo) {
    if (!session) return;
    await api.deleteLead(session.token, lead.id);
    setLeads((prev) => prev.filter((l) => l.id !== lead.id));
    notify(`Contato de ${lead.name} excluído.`);
  }

  async function handleExportAccount() {
    if (!session) return;
    const json = await api.exportAccountData(session.token);
    const stamp = new Date().toISOString().slice(0, 10);
    downloadTextFile(`vistora360-meus-dados-${stamp}.json`, json, 'application/json');
    notify('Dados da conta baixados em JSON.');
  }

  async function handleDeleteAccount(password: string) {
    if (!session) return;
    await api.deleteAccount(session.token, password);
    handleLogout();
    notify('Conta excluída. Imóveis, leads e métricas foram apagados.');
  }

  function handleMetricsPeriod(period: MetricsPeriod) {
    setMetricsPeriod(period);
    if (!session) return;
    void api
      .getMetrics(session.token, period)
      .then(setMetrics)
      .catch(() => notify('Não foi possível carregar o relatório desse período.'));
  }

  async function handleExportLeads(status: LeadStatus | 'all') {
    if (!session) return;
    const csv = await api.exportLeadsCsv(session.token, { status, period: metricsPeriod });
    const stamp = new Date().toISOString().slice(0, 10);
    downloadTextFile(`vistora360-leads-${stamp}.csv`, csv, 'text/csv;charset=utf-8');
    notify('Planilha de leads baixada.');
  }

  async function saveContact(patch: {
    contactEmail: string | null;
    contactPhone: string | null;
  }) {
    if (!session) throw new Error('Entre no painel primeiro.');
    const agency = await api.updateAgency(session.token, patch);
    const next = { ...session, agency };
    saveSession(next);
    setSession(next);
    return agency;
  }

  const current =
    screen.kind === 'viewer' || screen.kind === 'editor'
      ? screen.source === 'panel'
        ? (panelTour ?? undefined)
        : tours.find((t) => t.id === screen.tourId)
      : undefined;

  const backTarget: Screen =
    screen.kind === 'viewer' || screen.kind === 'editor'
      ? screen.source === 'panel'
        ? { kind: 'panel' }
        : { kind: 'library' }
      : { kind: 'library' };

  return (
    <>
      {screen.kind === 'legal' ? (
        <Legal page={screen.page} />
      ) : screen.kind === 'public' ? (
        <PublicTour slug={screen.slug} />
      ) : screen.kind === 'panel' ? (
        <Panel
          session={session}
          properties={properties}
          loading={panelLoading}
          onLogin={handleLogin}
          onRegister={handleRegister}
          onLogout={handleLogout}
          onCreate={() => void createProperty()}
          onOpen={(t) => openProperty(t, 'viewer')}
          onEdit={(t) => openProperty(t, 'editor')}
          onDelete={(p) => void deleteProperty(p)}
          onTogglePublish={(p) => void togglePublish(p)}
          onSaveContact={saveContact}
          billing={billing}
          metrics={metrics}
          metricsPeriod={metricsPeriod}
          onMetricsPeriod={handleMetricsPeriod}
          onExportLeads={handleExportLeads}
          leads={leads}
          onLeadStatus={handleLeadStatus}
          onDeleteLead={handleDeleteLead}
          onExportAccount={handleExportAccount}
          onDeleteAccount={handleDeleteAccount}
          onCheckout={handleCheckout}
          onCancelSubscription={handleCancelSubscription}
          notify={notify}
          onBackToLocal={() => setScreen({ kind: 'library' })}
        />
      ) : screen.kind === 'library' || !current ? (
        <Library
          tours={tours}
          onOpen={(t) => {
            setPanelTour(null);
            setScreen({ kind: 'viewer', tourId: t.id, source: 'local' });
          }}
          onEdit={(t) => {
            setPanelTour(null);
            setScreen({ kind: 'editor', tourId: t.id, source: 'local' });
          }}
          onCreate={createNew}
          onDemo={openDemo}
          onImport={handleImport}
          onExport={(t) => {
            downloadTextFile(`${slugify(t.name)}.vistora360.json`, exportTour(t));
            notify('Tour exportado. Envie o arquivo para quem quiser visitar.');
          }}
          onDuplicate={(t) => {
            upsertLocal(duplicateTour(t));
            notify('Tour duplicado.');
          }}
          onDelete={(t) => {
            setTours((prev) => prev.filter((x) => x.id !== t.id));
            notify(`"${t.name}" excluído.`);
          }}
          onPanel={() => setScreen({ kind: 'panel' })}
        />
      ) : screen.kind === 'viewer' ? (
        <Viewer
          tour={current}
          onBack={() => setScreen(backTarget)}
          onEdit={() => setScreen({ kind: 'editor', tourId: current.id, source: screen.source })}
        />
      ) : (
        <Editor
          tour={current}
          onChange={upsert}
          onBack={() => setScreen(backTarget)}
          onPreview={() =>
            setScreen({ kind: 'viewer', tourId: current.id, source: screen.source })
          }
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
