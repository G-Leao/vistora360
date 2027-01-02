import { useState } from 'react';
import {
  Archive,
  BarChart3,
  Building2,
  Check,
  CreditCard,
  Download,
  Eye,
  EyeOff,
  Globe,
  Home,
  Inbox,
  Link2,
  LogIn,
  LogOut,
  Mail,
  MessageCircle,
  Pencil,
  Phone,
  Play,
  Plus,
  RotateCcw,
  Timer,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import type { Tour } from '../lib/types';
import type {
  AgencyInfo,
  ApiProperty,
  BillingInfo,
  LeadInfo,
  LeadStatus,
  MetricsInfo,
  MetricsPeriod,
  Session,
} from '../lib/api';
import { formatDuration } from '../lib/analytics';
import { whatsappDigits } from '../lib/share';
import { copyText, publicTourUrl, whatsappShareUrl } from '../lib/share';

interface Props {
  session: Session | null;
  properties: ApiProperty[];
  loading: boolean;
  onLogin: (email: string, password: string) => Promise<void>;
  onRegister: (input: {
    agencyName: string;
    name: string;
    email: string;
    password: string;
  }) => Promise<void>;
  onLogout: () => void;
  onCreate: () => void;
  onOpen: (tour: Tour) => void;
  onEdit: (tour: Tour) => void;
  onDelete: (property: ApiProperty) => void;
  onTogglePublish: (property: ApiProperty) => void;
  onSaveContact: (patch: {
    contactEmail: string | null;
    contactPhone: string | null;
  }) => Promise<AgencyInfo>;
  billing: BillingInfo | null;
  metrics: MetricsInfo | null;
  metricsPeriod: MetricsPeriod;
  onMetricsPeriod: (period: MetricsPeriod) => void;
  onExportLeads: (status: LeadStatus | 'all') => Promise<void>;
  leads: LeadInfo[];
  onLeadStatus: (lead: LeadInfo, status: LeadStatus) => Promise<void>;
  onDeleteLead: (lead: LeadInfo) => Promise<void>;
  onExportAccount: () => Promise<void>;
  onDeleteAccount: (password: string) => Promise<void>;
  onCheckout: (planId: string) => Promise<void>;
  onCancelSubscription: () => Promise<void>;
  notify: (msg: string) => void;
  onBackToLocal: () => void;
}

export default function Panel({
  session,
  properties,
  loading,
  onLogin,
  onRegister,
  onLogout,
  onCreate,
  onOpen,
  onEdit,
  onDelete,
  onTogglePublish,
  onSaveContact,
  billing,
  metrics,
  metricsPeriod,
  onMetricsPeriod,
  onExportLeads,
  leads,
  onLeadStatus,
  onDeleteLead,
  onExportAccount,
  onDeleteAccount,
  onCheckout,
  onCancelSubscription,
  notify,
  onBackToLocal,
}: Props) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [agencyName, setAgencyName] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [contactEmail, setContactEmail] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [contactLoadedFor, setContactLoadedFor] = useState<string | null>(null);
  const [checkoutBusy, setCheckoutBusy] = useState<string | null>(null);
  const [leadFilter, setLeadFilter] = useState<'all' | LeadStatus>('all');
  const [leadBusy, setLeadBusy] = useState<string | null>(null);
  const [exportBusy, setExportBusy] = useState(false);
  const [accountPassword, setAccountPassword] = useState('');
  const [accountBusy, setAccountBusy] = useState(false);
  if (session?.agency && contactLoadedFor !== session.agency.id) {
    setContactLoadedFor(session.agency.id);
    setContactEmail(session.agency.contactEmail ?? '');
    setContactPhone(session.agency.contactPhone ?? '');
  }

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      if (mode === 'login') await onLogin(email.trim(), password);
      else await onRegister({ agencyName: agencyName.trim(), name: name.trim(), email: email.trim(), password });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível entrar.');
    } finally {
      setBusy(false);
    }
  }

  if (!session) {
    return (
      <div className="library">
        <header className="library-hero">
          <div className="brand">
            <span className="brand-mark">
              <Building2 size={22} />
            </span>
            <div>
              <h1>Painel da imobiliária</h1>
              <p>Cadastre imóveis e monte o tour 360° de cada um</p>
            </div>
          </div>
        </header>
        <main className="library-main">
          <form
            className="panel-form"
            onSubmit={(e) => {
              e.preventDefault();
              void submit();
            }}
          >
            <div className="panel-tabs" role="tablist">
              <button
                type="button"
                className={mode === 'login' ? 'btn primary small' : 'btn small'}
                onClick={() => setMode('login')}
              >
                <LogIn size={15} /> Entrar
              </button>
              <button
                type="button"
                className={mode === 'register' ? 'btn primary small' : 'btn small'}
                onClick={() => setMode('register')}
              >
                <UserPlus size={15} /> Criar conta
              </button>
            </div>
            {mode === 'register' && (
              <>
                <label>
                  Nome da imobiliária
                  <input value={agencyName} onChange={(e) => setAgencyName(e.target.value)} required />
                </label>
                <label>
                  Seu nome
                  <input value={name} onChange={(e) => setName(e.target.value)} required />
                </label>
              </>
            )}
            <label>
              E-mail
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoComplete="email"
              />
            </label>
            <label>
              Senha
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={mode === 'register' ? 10 : 1}
                autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
              />
            </label>
            {error && (
              <p className="panel-error" role="alert">
                {error}
              </p>
            )}
            <button className="btn primary block" type="submit" disabled={busy}>
              {busy ? 'Aguarde…' : mode === 'login' ? 'Entrar no painel' : 'Criar conta da imobiliária'}
            </button>
            <p className="panel-hint">
              {mode === 'register'
                ? 'Ao criar a conta, você aceita os termos de uso e a política de privacidade.'
                : 'Conta de demonstração existe apenas no ambiente local de desenvolvimento.'}{' '}
              <a href="/termos">Termos</a> · <a href="/privacidade">Privacidade</a>
            </p>
          </form>
          <button className="btn ghost" onClick={onBackToLocal} style={{ marginTop: 18 }}>
            Voltar aos tours deste aparelho
          </button>
        </main>
      </div>
    );
  }

  return (
    <div className="library">
      <header className="library-hero">
        <div className="brand">
          <span className="brand-mark">
            <Building2 size={22} />
          </span>
          <div>
            <h1>{session.agency?.name ?? 'Minha imobiliária'}</h1>
            <p>
              {session.user.name} · {properties.length} imóvel
              {properties.length === 1 ? '' : 'is'} cadastrado{properties.length === 1 ? '' : 's'}
            </p>
          </div>
        </div>
        <div className="hero-actions">
          <button className="btn primary" onClick={onCreate}>
            <Plus size={18} /> Cadastrar imóvel
          </button>
          <button className="btn" onClick={onBackToLocal}>
            Tours deste aparelho
          </button>
          <button className="btn ghost" onClick={onLogout}>
            <LogOut size={16} /> Sair
          </button>
        </div>
      </header>
      <main className="library-main">
        <h2>Imóveis da imobiliária</h2>
        {loading ? (
          <p className="panel-hint">Carregando imóveis…</p>
        ) : properties.length === 0 ? (
          <div className="empty-card">
            <p>
              Nenhum imóvel ainda. Toque em <strong>Cadastrar imóvel</strong>, envie a planta
              baixa e a foto 360° de cada cômodo — o tour fica salvo na conta da imobiliária.
            </p>
          </div>
        ) : (
          <div className="tour-grid">
            {properties.map((property) => (
              <article key={property.id} className="tour-card">
                <button
                  type="button"
                  className="tour-cover"
                  onClick={() => onOpen(property.tour)}
                  aria-label={`Visitar ${property.name}`}
                >
                  {property.tour.rooms[0]?.image ? (
                    <img src={property.tour.rooms[0].image} alt="" />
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
                  <strong>{property.name}</strong>
                  <span>
                    {property.description ??
                      `${property.roomsCount} cômodo${property.roomsCount === 1 ? '' : 's'}`}
                  </span>
                  <small>
                    {property.status === 'published'
                      ? `Publicado · /tour/${property.slug}`
                      : `Rascunho · /tour/${property.slug}`}
                  </small>
                </div>
                <div className="tour-actions wrap">
                  <button className="btn small" onClick={() => onEdit(property.tour)}>
                    <Pencil size={15} /> Editar tour
                  </button>
                  {property.status === 'published' ? (
                    <>
                      <button
                        className="btn small"
                        onClick={() =>
                          void copyText(publicTourUrl(property.slug, window.location.origin)).then(
                            (ok) =>
                              notify(
                                ok
                                  ? 'Link público copiado. Cole no anúncio.'
                                  : 'Não foi possível copiar o link.',
                              ),
                          )
                        }
                      >
                        <Link2 size={15} /> Copiar link
                      </button>
                      <a
                        className="btn small"
                        href={whatsappShareUrl(
                          `Visite o imóvel "${property.name}" em 360° pelo celular:`,
                          publicTourUrl(property.slug, window.location.origin),
                        )}
                        target="_blank"
                        rel="noreferrer"
                      >
                        <MessageCircle size={15} /> WhatsApp
                      </a>
                      <a
                        className="btn small"
                        href={publicTourUrl(property.slug, window.location.origin)}
                        target="_blank"
                        rel="noreferrer"
                      >
                        <Globe size={15} /> Ver página
                      </a>
                      <button className="btn small ghost" onClick={() => onTogglePublish(property)}>
                        <EyeOff size={15} /> Despublicar
                      </button>
                    </>
                  ) : (
                    <button className="btn small primary" onClick={() => onTogglePublish(property)}>
                      <Eye size={15} /> Publicar tour
                    </button>
                  )}
                  <button
                    className="icon-btn dark danger"
                    onClick={() => onDelete(property)}
                    aria-label={`Excluir ${property.name}`}
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}


        <section className="panel-metrics">
          <h2>
            <BarChart3 size={20} /> Métricas dos tours
          </h2>
          <div className="panel-tabs metrics-period" role="tablist" aria-label="Período do relatório">
            {(
              [
                ['7d', '7 dias'],
                ['30d', '30 dias'],
                ['90d', '90 dias'],
                ['all', 'Tudo'],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                className={metricsPeriod === value ? 'btn primary small' : 'btn small'}
                onClick={() => onMetricsPeriod(value)}
              >
                {label}
              </button>
            ))}
          </div>
          {!metrics ? (
            <p className="panel-hint">Carregando métricas…</p>
          ) : (
            <>
              <div className="metrics-totals">
                <div className="metric-card">
                  <Eye size={18} />
                  <strong>{metrics.totals.visits}</strong>
                  <span>visitas aos tours</span>
                </div>
                <div className="metric-card">
                  <Users size={18} />
                  <strong>{metrics.totals.uniqueVisitors}</strong>
                  <span>visitantes únicos</span>
                </div>
                <div className="metric-card">
                  <MessageCircle size={18} />
                  <strong>{metrics.totals.whatsappClicks}</strong>
                  <span>cliques no WhatsApp</span>
                </div>
                <div className="metric-card">
                  <Inbox size={18} />
                  <strong>{metrics.totals.leads}</strong>
                  <span>
                    leads · {metrics.totals.conversionRate.toLocaleString('pt-BR')}% das visitas
                  </span>
                </div>
                <div className="metric-card">
                  <Timer size={18} />
                  <strong>{formatDuration(metrics.totals.avgDurationSeconds)}</strong>
                  <span>tempo médio no tour</span>
                </div>
              </div>
              {metrics.daily.length > 0 && (
                <div className="metrics-daily" aria-label="Visitas e leads por dia">
                  {metrics.daily.map((day) => {
                    const max = Math.max(1, ...metrics.daily.map((d) => d.visits));
                    const label = new Date(`${day.date}T12:00:00`).toLocaleDateString('pt-BR', {
                      day: '2-digit',
                      month: '2-digit',
                    });
                    return (
                      <div
                        key={day.date}
                        className="metrics-day"
                        title={`${label}: ${day.visits} visita(s), ${day.leads} lead(s)`}
                      >
                        <span
                          className="metrics-bar"
                          style={{ height: `${Math.max(4, (day.visits / max) * 100)}%` }}
                        />
                        {day.leads > 0 && <span className="metrics-lead-dot" />}
                      </div>
                    );
                  })}
                </div>
              )}
              {metrics.daily.length > 0 && (
                <p className="panel-hint metrics-daily-hint">
                  Barras: visitas por dia no período. Ponto destacado: dia com lead novo.
                </p>
              )}
              {metrics.properties.length === 0 ? (
                <p className="panel-hint">
                  Cadastre e publique um imóvel para começar a medir visitas e leads.
                </p>
              ) : (
                <div className="metrics-list">
                  {metrics.properties.map((m) => (
                    <article key={m.propertyId} className="metrics-row">
                      <div className="metrics-row-head">
                        <strong>{m.name}</strong>
                        <small>
                          {m.status === 'published' ? `Publicado · /tour/${m.slug}` : 'Rascunho'}
                          {m.lastVisitAt
                            ? ` · última visita em ${new Date(m.lastVisitAt).toLocaleDateString('pt-BR')}`
                            : ' · nenhuma visita ainda'}
                        </small>
                      </div>
                      <dl className="metrics-numbers">
                        <div><dt>Visitas</dt><dd>{m.visits}</dd></div>
                        <div><dt>Únicos</dt><dd>{m.uniqueVisitors}</dd></div>
                        <div><dt>Cômodos vistos</dt><dd>{m.roomViews}</dd></div>
                        <div><dt>WhatsApp</dt><dd>{m.whatsappClicks}</dd></div>
                        <div><dt>Leads</dt><dd>{m.leads}</dd></div>
                        <div>
                          <dt>Conversão</dt>
                          <dd>{m.conversionRate.toLocaleString('pt-BR')}%</dd>
                        </div>
                        <div><dt>Tempo médio</dt><dd>{formatDuration(m.avgDurationSeconds)}</dd></div>
                      </dl>
                      {(m.topRooms.length > 0 || m.sources.length > 0) && (
                        <p className="metrics-detail">
                          {m.topRooms.length > 0 &&
                            `Cômodos mais vistos: ${m.topRooms
                              .map((r) => `${r.roomName} (${r.views})`)
                              .join(' · ')}`}
                          {m.topRooms.length > 0 && m.sources.length > 0 && ' — '}
                          {m.sources.length > 0 &&
                            `Origem: ${m.sources
                              .map((src) => `${src.source} (${src.visits})`)
                              .join(' · ')}`}
                        </p>
                      )}
                    </article>
                  ))}
                </div>
              )}
              <p className="panel-hint">
                Dica: cole o link do anúncio com <code>?utm_source=instagram</code> (ou facebook,
                google…) no fim para saber de onde cada visita veio.
              </p>
            </>
          )}
        </section>

        <section className="panel-leads">
          <h2>
            <Inbox size={20} /> Caixa de leads
            {leads.some((l) => l.status === 'new') && (
              <span className="lead-new-count">
                {leads.filter((l) => l.status === 'new').length} novo
                {leads.filter((l) => l.status === 'new').length === 1 ? '' : 's'}
              </span>
            )}
          </h2>
          <div className="panel-tabs" role="tablist" aria-label="Filtrar leads">
            {(
              [
                ['all', 'Todos'],
                ['new', 'Novos'],
                ['contacted', 'Contatados'],
                ['archived', 'Arquivados'],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                className={leadFilter === value ? 'btn primary small' : 'btn small'}
                onClick={() => setLeadFilter(value)}
              >
                {label}
              </button>
            ))}
            <button
              type="button"
              className="btn small metrics-export"
              disabled={exportBusy || leads.length === 0}
              onClick={() => {
                setExportBusy(true);
                void onExportLeads(leadFilter)
                  .catch((err: unknown) =>
                    notify(err instanceof Error ? err.message : 'Não foi possível exportar os leads.'),
                  )
                  .finally(() => setExportBusy(false));
              }}
            >
              <Download size={15} /> Exportar planilha
            </button>
          </div>
          {leads.filter((l) => leadFilter === 'all' || l.status === leadFilter).length === 0 ? (
            <div className="empty-card">
              <p>
                Nenhum lead aqui ainda. Quando alguém preencher o formulário de interesse no tour
                público, o contato cai nesta caixa.
              </p>
            </div>
          ) : (
            <div className="leads-list">
              {leads
                .filter((l) => leadFilter === 'all' || l.status === leadFilter)
                .map((lead) => {
                  const digits = whatsappDigits(lead.phone);
                  const busy = leadBusy === lead.id;
                  const changeStatus = (status: LeadStatus) => {
                    setLeadBusy(lead.id);
                    void onLeadStatus(lead, status)
                      .catch((err: unknown) =>
                        notify(err instanceof Error ? err.message : 'Não foi possível atualizar o lead.'),
                      )
                      .finally(() => setLeadBusy(null));
                  };
                  return (
                    <article key={lead.id} className={`lead-card status-${lead.status}`}>
                      <div className="lead-head">
                        <strong>{lead.name}</strong>
                        <span className="lead-status">
                          {lead.status === 'new'
                            ? 'Novo'
                            : lead.status === 'contacted'
                              ? 'Contatado'
                              : 'Arquivado'}
                        </span>
                      </div>
                      <p className="lead-meta">
                        {lead.propertyName ?? 'Imóvel'} · origem {lead.source} ·{' '}
                        {new Date(lead.createdAt).toLocaleString('pt-BR', {
                          day: '2-digit',
                          month: '2-digit',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </p>
                      <p className="lead-contact">
                        <Phone size={15} /> {lead.phone}
                        {lead.email && (
                          <>
                            {' · '}
                            <Mail size={15} /> {lead.email}
                          </>
                        )}
                      </p>
                      {lead.message && <p className="lead-message">“{lead.message}”</p>}
                      <div className="btn-row">
                        {digits.length >= 12 && (
                          <a
                            className="btn small primary"
                            href={`https://wa.me/${digits}?text=${encodeURIComponent(
                              `Olá, ${lead.name.split(' ')[0]}! Recebi seu interesse no imóvel ${lead.propertyName ?? ''} pelo tour virtual. Posso te passar mais detalhes?`,
                            )}`}
                            target="_blank"
                            rel="noreferrer"
                          >
                            <MessageCircle size={15} /> Chamar no WhatsApp
                          </a>
                        )}
                        {lead.status === 'new' && (
                          <button
                            className="btn small"
                            disabled={busy}
                            onClick={() => changeStatus('contacted')}
                          >
                            <Check size={15} /> Marcar contatado
                          </button>
                        )}
                        {lead.status !== 'archived' ? (
                          <button
                            className="btn small ghost"
                            disabled={busy}
                            onClick={() => changeStatus('archived')}
                          >
                            <Archive size={15} /> Arquivar
                          </button>
                        ) : (
                          <button
                            className="btn small ghost"
                            disabled={busy}
                            onClick={() => changeStatus('new')}
                          >
                            <RotateCcw size={15} /> Reabrir
                          </button>
                        )}
                        <button
                          className="btn small ghost"
                          disabled={busy}
                          onClick={() => {
                            setLeadBusy(lead.id);
                            void onDeleteLead(lead)
                              .catch((err: unknown) =>
                                notify(
                                  err instanceof Error
                                    ? err.message
                                    : 'Não foi possível excluir o lead.',
                                ),
                              )
                              .finally(() => setLeadBusy(null));
                          }}
                        >
                          <Trash2 size={15} /> Excluir contato
                        </button>
                      </div>
                    </article>
                  );
                })}
            </div>
          )}
        </section>

        <section className="panel-plans">
          <h2>Plano e assinatura</h2>
          {!billing ? (
            <p className="panel-hint">Carregando plano da conta…</p>
          ) : (
            <>
              <div className="plan-current">
                <div>
                  <strong>
                    <CreditCard size={17} /> Plano {billing.plan.name}
                  </strong>
                  <span>
                    {billing.subscription.status === 'trial'
                      ? `Período de teste${billing.subscription.currentPeriodEnd ? ` até ${new Date(billing.subscription.currentPeriodEnd).toLocaleDateString('pt-BR')}` : ''}`
                      : billing.subscription.status === 'active'
                        ? billing.subscription.cancelAtPeriodEnd
                          ? 'Ativo, com cancelamento agendado para o fim do período'
                          : 'Assinatura ativa'
                        : billing.subscription.status === 'past_due'
                          ? 'Pagamento pendente — regularize para voltar a publicar'
                          : 'Assinatura cancelada'}
                  </span>
                  <span>
                    {billing.usage.published} de{' '}
                    {billing.usage.limit === null ? '∞' : billing.usage.limit} imóveis publicados
                  </span>
                </div>
                {billing.usage.limit !== null && (
                  <div
                    className="plan-usage"
                    role="progressbar"
                    aria-valuenow={billing.usage.published}
                    aria-valuemin={0}
                    aria-valuemax={billing.usage.limit}
                    aria-label="Imóveis publicados no plano"
                  >
                    <span
                      style={{
                        width: `${Math.min(100, (billing.usage.published / billing.usage.limit) * 100)}%`,
                      }}
                    />
                  </div>
                )}
                {!billing.subscription.cancelAtPeriodEnd &&
                  billing.subscription.status !== 'canceled' && (
                    <button
                      className="btn small ghost"
                      onClick={() =>
                        void onCancelSubscription().catch((err: unknown) =>
                          notify(
                            err instanceof Error ? err.message : 'Não foi possível cancelar.',
                          ),
                        )
                      }
                    >
                      Cancelar renovação
                    </button>
                  )}
              </div>
              {billing.checkout.mode === 'demo' && (
                <p className="panel-hint plan-demo-note">
                  Pagamento em modo demonstração: escolher um plano não cobra nada e não muda o
                  plano da conta até o Mercado Pago ser conectado com a chave real.
                </p>
              )}
              <div className="plan-grid">
                {billing.plans.map((plan) => {
                  const current = plan.id === billing.plan.id;
                  return (
                    <article
                      key={plan.id}
                      className={plan.highlighted ? 'plan-card highlighted' : 'plan-card'}
                    >
                      {plan.highlighted && <span className="plan-badge">Para carteira ativa</span>}
                      <h3>{plan.name}</h3>
                      <p className="plan-tagline">{plan.tagline}</p>
                      <p className="plan-price">
                        {(plan.priceCents / 100).toLocaleString('pt-BR', {
                          style: 'currency',
                          currency: 'BRL',
                        })}
                        <span>/mês</span>
                      </p>
                      <ul>
                        {plan.features.map((feature) => (
                          <li key={feature}>
                            <Check size={15} /> {feature}
                          </li>
                        ))}
                      </ul>
                      <button
                        className={current ? 'btn block' : 'btn primary block'}
                        disabled={current || checkoutBusy !== null}
                        onClick={() => {
                          setCheckoutBusy(plan.id);
                          void onCheckout(plan.id)
                            .catch((err: unknown) =>
                              notify(
                                err instanceof Error
                                  ? err.message
                                  : 'Não foi possível abrir o checkout.',
                              ),
                            )
                            .finally(() => setCheckoutBusy(null));
                        }}
                      >
                        {current
                          ? 'Plano atual'
                          : checkoutBusy === plan.id
                            ? 'Abrindo checkout…'
                            : `Assinar ${plan.name}`}
                      </button>
                    </article>
                  );
                })}
              </div>
            </>
          )}
        </section>
        <section className="panel-contact">
          <h2>Meus dados</h2>
          <p className="panel-hint">
            Baixe os dados da conta em JSON ou exclua a conta com tudo que ela guarda (imóveis,
            leads e métricas). A exclusão pede a senha e não tem volta. Veja a{' '}
            <a href="/privacidade">política de privacidade</a> e os <a href="/termos">termos</a>.
          </p>
          <div className="btn-row">
            <button
              className="btn small"
              disabled={accountBusy}
              onClick={() => {
                setAccountBusy(true);
                void onExportAccount()
                  .catch((err: unknown) =>
                    notify(err instanceof Error ? err.message : 'Não foi possível exportar.'),
                  )
                  .finally(() => setAccountBusy(false));
              }}
            >
              <Download size={15} /> Baixar meus dados
            </button>
          </div>
          <form
            className="panel-contact-form"
            onSubmit={(e) => {
              e.preventDefault();
              setAccountBusy(true);
              void onDeleteAccount(accountPassword)
                .catch((err: unknown) =>
                  notify(err instanceof Error ? err.message : 'Não foi possível excluir a conta.'),
                )
                .finally(() => setAccountBusy(false));
            }}
          >
            <label>
              Senha para excluir a conta
              <input
                type="password"
                value={accountPassword}
                onChange={(e) => setAccountPassword(e.target.value)}
                autoComplete="current-password"
                required
              />
            </label>
            <button className="btn small ghost" type="submit" disabled={accountBusy || !accountPassword}>
              <Trash2 size={15} /> Excluir minha conta
            </button>
          </form>
        </section>
        <section className="panel-contact">
          <h2>Contato público da imobiliária</h2>
          <p className="panel-hint">
            É o contato que aparece na página pública de cada tour publicado.
          </p>
          <form
            className="panel-contact-form"
            onSubmit={(e) => {
              e.preventDefault();
              void onSaveContact({
                contactEmail: contactEmail.trim() || null,
                contactPhone: contactPhone.trim() || null,
              })
                .then(() => notify('Contato público atualizado.'))
                .catch((err: unknown) =>
                  notify(err instanceof Error ? err.message : 'Não foi possível salvar o contato.'),
                );
            }}
          >
            <label>
              E-mail de contato
              <input
                type="email"
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                placeholder="vendas@suaimobiliaria.com.br"
              />
            </label>
            <label>
              WhatsApp (com DDD)
              <input
                type="tel"
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                placeholder="(42) 99999-0000"
              />
            </label>
            <button className="btn primary" type="submit">
              Salvar contato
            </button>
          </form>
        </section>
      </main>
      <footer className="library-footer">
        Vistora360 · painel da imobiliária · <a href="/privacidade">Privacidade</a> ·{' '}
        <a href="/termos">Termos</a>
      </footer>
    </div>
  );
}
