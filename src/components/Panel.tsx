import { useState } from 'react';
import { Building2, Home, LogIn, LogOut, Pencil, Play, Plus, Trash2, UserPlus } from 'lucide-react';
import type { Tour } from '../lib/types';
import type { ApiProperty, Session } from '../lib/api';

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
  onBackToLocal,
}: Props) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [agencyName, setAgencyName] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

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
                    {property.status === 'published' ? 'Publicado' : 'Rascunho'} · /{property.slug}
                  </small>
                </div>
                <div className="tour-actions">
                  <button className="btn small" onClick={() => onEdit(property.tour)}>
                    <Pencil size={15} /> Editar tour
                  </button>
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
      </main>
      <footer className="library-footer">
        Vistora360 · painel da imobiliária · os imóveis ficam salvos na sua conta
      </footer>
    </div>
  );
}
