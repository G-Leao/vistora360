import { useEffect, useRef, useState } from 'react';
import { Building2, CheckCircle2, DoorOpen, Link2, Loader2, Mail, MapPin, MessageCircle, Send, Share2 } from 'lucide-react';
import { api, type PublicTour as PublicTourData } from '../lib/api';
import { copyText, publicTourUrl, whatsappContactUrl, whatsappShareUrl } from '../lib/share';
import { currentSource, visitSessionId } from '../lib/analytics';
import Viewer from './Viewer';

/** Atualiza título e metadados sociais da página pública. */
function applyMeta(data: PublicTourData) {
  const { property, agency } = data;
  const title = `${property.name} — visita virtual 360°`;
  const description =
    property.description ??
    `Ande pelo imóvel em 360°${agency ? ` · ${agency.name}` : ''} · Vistora360`;
  document.title = title;
  const set = (selector: string, attr: string, value: string) => {
    let el = document.head.querySelector<HTMLMetaElement>(selector);
    if (!el) {
      el = document.createElement('meta');
      const [key, val] = selector.includes('property=')
        ? ['property', selector.match(/"([^"]+)"/)?.[1] ?? '']
        : ['name', selector.match(/"([^"]+)"/)?.[1] ?? ''];
      el.setAttribute(key, val);
      document.head.appendChild(el);
    }
    el.setAttribute(attr, value);
  };
  set('meta[name="description"]', 'content', description);
  set('meta[property="og:type"]', 'content', 'website');
  set('meta[property="og:site_name"]', 'content', 'Vistora360');
  set('meta[property="og:title"]', 'content', title);
  set('meta[property="og:description"]', 'content', description);
  set('meta[property="og:url"]', 'content', window.location.href);
  const cover = property.tour.rooms.find((r) => r.image?.startsWith('http'))?.image;
  if (cover) set('meta[property="og:image"]', 'content', cover);
  set('meta[name="twitter:card"]', 'content', cover ? 'summary_large_image' : 'summary');
  set('meta[name="twitter:title"]', 'content', title);
  set('meta[name="twitter:description"]', 'content', description);
}

export default function PublicTour({ slug }: { slug: string }) {
  const [data, setData] = useState<PublicTourData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [leadForm, setLeadForm] = useState({ name: '', phone: '', email: '', message: '', website: '' });
  const [leadConsent, setLeadConsent] = useState(false);
  const [leadState, setLeadState] = useState<'idle' | 'sending' | 'sent'>('idle');
  const [leadError, setLeadError] = useState<string | null>(null);
  const visitStartedAt = useRef<number | null>(null);
  const durationSent = useRef(false);

  useEffect(() => {
    let cancelled = false;
    api
      .getPublicTour(slug)
      .then((result) => {
        if (cancelled) return;
        setData(result);
        applyMeta(result);
      })
      .catch((e: unknown) => {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : 'Não foi possível abrir este tour.');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [slug]);

  // Fase 4: registra a visita (anônima) e o tempo de permanência.
  useEffect(() => {
    if (!data) return;
    const sessionId = visitSessionId();
    const source = currentSource();
    if (visitStartedAt.current === null) {
      visitStartedAt.current = Date.now();
      api.trackEvent(slug, { type: 'view', sessionId, source });
      const firstRoom = data.property.tour.rooms[0];
      if (firstRoom) {
        api.trackEvent(slug, { type: 'room', sessionId, roomId: firstRoom.id, source });
      }
    }
    const sendDuration = () => {
      if (durationSent.current || visitStartedAt.current === null) return;
      const seconds = Math.round((Date.now() - visitStartedAt.current) / 1000);
      if (seconds < 2) return;
      durationSent.current = true;
      api.trackEvent(slug, {
        type: 'duration',
        sessionId,
        source,
        durationSeconds: Math.min(seconds, 3600),
      });
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') sendDuration();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', sendDuration);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', sendDuration);
      sendDuration();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, slug]);

  if (error) {
    return (
      <div className="public-page">
        <div className="empty-screen">
          <MapPin size={40} />
          <h1>Tour não encontrado</h1>
          <p>{error} Confira o link ou peça um novo para a imobiliária.</p>
          <a className="btn primary" href="/">
            Conhecer o Vistora360
          </a>
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="public-page">
        <div className="empty-screen">
          <p>Abrindo a visita virtual…</p>
        </div>
      </div>
    );
  }

  const { property, agency } = data;
  const url = publicTourUrl(property.slug, window.location.origin);
  const whatsapp = agency?.contactPhone
    ? whatsappContactUrl(agency.contactPhone, property.name)
    : null;

  async function share() {
    const payload = {
      title: `${property.name} — visita virtual 360°`,
      text: property.description ?? 'Ande pelo imóvel em 360° pelo celular.',
      url,
    };
    if (navigator.share) {
      try {
        await navigator.share(payload);
        return;
      } catch {
        // usuário cancelou: não insiste
        return;
      }
    }
    if (await copyText(url)) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2600);
    }
  }

  function trackWhatsapp() {
    api.trackEvent(slug, {
      type: 'whatsapp_click',
      sessionId: visitSessionId(),
      source: currentSource(),
    });
  }

  async function submitLead() {
    if (leadState === 'sending') return;
    setLeadState('sending');
    setLeadError(null);
    try {
      await api.sendLead(slug, {
        name: leadForm.name.trim(),
        phone: leadForm.phone.trim(),
        email: leadForm.email.trim() || null,
        message: leadForm.message.trim() || null,
        source: currentSource(),
        sessionId: visitSessionId(),
        consent: true,
        website: leadForm.website,
      });
      setLeadState('sent');
    } catch (e) {
      setLeadState('idle');
      setLeadError(e instanceof Error ? e.message : 'Não foi possível enviar. Tente de novo.');
    }
  }

  return (
    <div className="public-page">
      <header className="public-hero">
        <div className="public-agency">
          <span className="brand-mark small">
            <Building2 size={18} />
          </span>
          <span>{agency?.name ?? 'Imobiliária'}</span>
          <span className="public-badge">Visita virtual 360°</span>
        </div>
        <h1>{property.name}</h1>
        {property.description && <p className="public-description">{property.description}</p>}
        <p className="public-meta">
          <DoorOpen size={16} /> {property.roomsCount} cômodo
          {property.roomsCount === 1 ? '' : 's'} para visitar · arraste para olhar ao redor e
          toque nas portas para andar pela casa
        </p>
      </header>

      <section className="public-stage" aria-label={`Tour 360° de ${property.name}`}>
        <Viewer
          tour={property.tour}
          embedded
          onRoomChange={(room) =>
            api.trackEvent(slug, {
              type: 'room',
              sessionId: visitSessionId(),
              roomId: room.id,
              source: currentSource(),
            })
          }
        />
      </section>

      <main className="public-main">
        <section className="public-card">
          <h2>Cômodos do tour</h2>
          <ul className="public-rooms">
            {property.tour.rooms.map((room) => (
              <li key={room.id}>
                <strong>{room.name}</strong>
                {room.description && <span>{room.description}</span>}
              </li>
            ))}
          </ul>
        </section>

        <section className="public-card public-contact">
          <h2>Gostou do imóvel?</h2>
          <p>
            Fale com a {agency?.name ?? 'imobiliária'} e agende a visita presencial.
          </p>
          <div className="btn-row">
            {whatsapp && (
              <a
                className="btn primary"
                href={whatsapp}
                target="_blank"
                rel="noreferrer"
                onClick={trackWhatsapp}
              >
                <MessageCircle size={18} /> Chamar no WhatsApp
              </a>
            )}
            {agency?.contactEmail && (
              <a
                className="btn"
                href={`mailto:${agency.contactEmail}?subject=${encodeURIComponent(
                  `Interesse no imóvel ${property.name}`,
                )}`}
              >
                <Mail size={18} /> {agency.contactEmail}
              </a>
            )}
            {!whatsapp && !agency?.contactEmail && (
              <p className="hint">A imobiliária ainda não cadastrou contato público.</p>
            )}
          </div>
          <div className="btn-row">
            <button className="btn small" onClick={() => void share()}>
              <Share2 size={15} /> Compartilhar tour
            </button>
            <a
              className="btn small"
              href={whatsappShareUrl(
                `Visite o imóvel "${property.name}" em 360° pelo celular:`,
                url,
              )}
              target="_blank"
              rel="noreferrer"
            >
              <MessageCircle size={15} /> Enviar no WhatsApp
            </a>
            <button
              className="btn small"
              onClick={() =>
                void copyText(url).then((ok) => {
                  if (ok) {
                    setCopied(true);
                    window.setTimeout(() => setCopied(false), 2600);
                  }
                })
              }
            >
              <Link2 size={15} /> {copied ? 'Link copiado' : 'Copiar link'}
            </button>
          </div>
        </section>
        <section className="public-card public-lead" id="interesse">
          <h2>Tenho interesse</h2>
          {leadState === 'sent' ? (
            <p className="lead-sent" role="status">
              <CheckCircle2 size={20} /> Interesse registrado. A {agency?.name ?? 'imobiliária'}{' '}
              entra em contato em breve pelo telefone que você deixou.
            </p>
          ) : (
            <>
              <p>Deixe seu contato que a {agency?.name ?? 'imobiliária'} te chama sobre este imóvel.</p>
              <form
                className="lead-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  void submitLead();
                }}
              >
                <label>
                  Seu nome
                  <input
                    value={leadForm.name}
                    onChange={(e) => setLeadForm({ ...leadForm, name: e.target.value })}
                    required
                    minLength={2}
                    maxLength={80}
                    autoComplete="name"
                    disabled={leadState === 'sending'}
                  />
                </label>
                <label>
                  Telefone / WhatsApp (com DDD)
                  <input
                    type="tel"
                    value={leadForm.phone}
                    onChange={(e) => setLeadForm({ ...leadForm, phone: e.target.value })}
                    required
                    placeholder="(42) 99999-0000"
                    autoComplete="tel"
                    disabled={leadState === 'sending'}
                  />
                </label>
                <label>
                  E-mail (opcional)
                  <input
                    type="email"
                    value={leadForm.email}
                    onChange={(e) => setLeadForm({ ...leadForm, email: e.target.value })}
                    autoComplete="email"
                    disabled={leadState === 'sending'}
                  />
                </label>
                <label>
                  Mensagem (opcional)
                  <textarea
                    value={leadForm.message}
                    onChange={(e) => setLeadForm({ ...leadForm, message: e.target.value })}
                    maxLength={500}
                    rows={3}
                    placeholder="Quero agendar a visita presencial."
                    disabled={leadState === 'sending'}
                  />
                </label>
                {/* Isca anti-spam: fica fora da tela e fora da navegação por teclado. */}
                <input
                  className="lead-honeypot"
                  type="text"
                  name="website"
                  value={leadForm.website}
                  onChange={(e) => setLeadForm({ ...leadForm, website: e.target.value })}
                  tabIndex={-1}
                  autoComplete="off"
                  aria-hidden="true"
                />
                <label className="lead-consent">
                  <input
                    type="checkbox"
                    checked={leadConsent}
                    onChange={(e) => setLeadConsent(e.target.checked)}
                    required
                    disabled={leadState === 'sending'}
                  />
                  <span>
                    Autorizo a {agency?.name ?? 'imobiliária'} a entrar em contato comigo sobre
                    este imóvel pelo telefone e e-mail informados, conforme a{' '}
                    <a href="/privacidade" target="_blank" rel="noreferrer">
                      política de privacidade
                    </a>
                    .
                  </span>
                </label>
                {leadError && (
                  <p className="panel-error" role="alert">
                    {leadError}
                  </p>
                )}
                <button
                  className="btn primary block"
                  type="submit"
                  disabled={leadState === 'sending' || !leadConsent}
                >
                  {leadState === 'sending' ? (
                    <>
                      <Loader2 size={17} className="spin" /> Enviando…
                    </>
                  ) : (
                    <>
                      <Send size={17} /> Enviar meu interesse
                    </>
                  )}
                </button>
              </form>
            </>
          )}
        </section>
      </main>

      {whatsapp && (
        <div className="public-cta-bar">
          <a className="btn primary" href={whatsapp} target="_blank" rel="noreferrer" onClick={trackWhatsapp}>
            <MessageCircle size={18} /> WhatsApp
          </a>
          <a className="btn" href="#interesse">
            Tenho interesse
          </a>
        </div>
      )}

      <footer className="library-footer">
        Tour criado com <a href="/">Vistora360</a> · <a href="/privacidade">Privacidade</a> ·{' '}
        <a href="/termos">Termos</a>
      </footer>
    </div>
  );
}
