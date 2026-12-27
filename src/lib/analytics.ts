/**
 * Medição anônima do tour público (Fase 4).
 *
 * A sessão é um id aleatório guardado só na aba (sessionStorage): serve para
 * não contar recarregamento como visita nova e para visitantes únicos, sem
 * identificar a pessoa. A origem vem do utm_source do link do anúncio ou,
 * sem ele, do domínio de onde a pessoa veio.
 */

const SESSION_KEY = 'vistora360:visit-session:v1';

export function visitSessionId(): string {
  try {
    const existing = sessionStorage.getItem(SESSION_KEY);
    if (existing) return existing;
    const id =
      typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : `sessao-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
    sessionStorage.setItem(SESSION_KEY, id);
    return id;
  } catch {
    return `sessao-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
  }
}

/** utm_source manda; sem ele, o domínio de referência; sem os dois, direto. */
export function parseSource(search: string, referrer: string): string {
  const utm = new URLSearchParams(search).get('utm_source')?.trim().toLowerCase();
  if (utm) return utm.slice(0, 60);
  if (referrer) {
    try {
      const host = new URL(referrer).hostname.toLowerCase();
      if (host) return host.slice(0, 60);
    } catch {
      // referência ilegível: cai para direto
    }
  }
  return 'direto';
}

export function currentSource(): string {
  return parseSource(window.location.search, document.referrer);
}

/** 90 -> "1min 30s"; 45 -> "45s"; null -> "—". */
export function formatDuration(seconds: number | null): string {
  if (seconds === null) return '—';
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return rest ? `${minutes}min ${rest}s` : `${minutes}min`;
}
