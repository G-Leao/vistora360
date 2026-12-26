import { useEffect, useState } from 'react';
import { Building2, DoorOpen, Link2, Mail, MapPin, MessageCircle, Share2 } from 'lucide-react';
import { api, type PublicTour as PublicTourData } from '../lib/api';
import { copyText, publicTourUrl, whatsappContactUrl, whatsappShareUrl } from '../lib/share';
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
        <Viewer tour={property.tour} embedded />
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
              <a className="btn primary" href={whatsapp} target="_blank" rel="noreferrer">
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
      </main>

      <footer className="library-footer">
        Tour criado com <a href="/">Vistora360</a> · visitas virtuais a partir da planta baixa
      </footer>
    </div>
  );
}
