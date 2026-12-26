import { useState } from 'react';
import {
  Building2,
  Check,
  CreditCard,
  Eye,
  EyeOff,
  Globe,
  Home,
  Link2,
  LogIn,
  LogOut,
  MessageCircle,
  Pencil,
  Play,
  Plus,
  Trash2,
  UserPlus,
} from 'lucide-react';
import type { Tour } from '../lib/types';
import type { AgencyInfo, ApiProperty, BillingInfo, Session } from '../lib/api';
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
                minLength={mode === 'register' ? 8 : 1}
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
              Para testar localmente: demo@vistora360.dev / Demo@2026 (API em modo demo).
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
                      {plan.highlighted && <span className="plan-badge">Mais escolhido</span>}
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
        Vistora360 · painel da imobiliária · publique o tour e cole o link no anúncio
      </footer>
    </div>
  );
}
