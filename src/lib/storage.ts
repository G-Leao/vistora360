import type { Tour } from './types';

const KEY = 'vistora360:tours:v1';

export function loadTours(): Tour[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (t): t is Tour =>
        typeof t === 'object' &&
        t !== null &&
        typeof (t as Tour).id === 'string' &&
        Array.isArray((t as Tour).rooms),
    );
  } catch {
    return [];
  }
}

/** Salva os tours. Retorna false se o armazenamento estiver cheio. */
export function saveTours(tours: Tour[]): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(tours));
    return true;
  } catch {
    return false;
  }
}
