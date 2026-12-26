/** Links públicos e compartilhamento do tour (Fase 2). */

export function publicTourPath(slug: string): string {
  return `/tour/${encodeURIComponent(slug)}`;
}

export function publicTourUrl(slug: string, origin: string): string {
  return `${origin.replace(/\/$/, '')}${publicTourPath(slug)}`;
}

/** Só dígitos, com DDI 55 quando o número brasileiro vem sem ele. */
export function whatsappDigits(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (!digits) return '';
  return digits.length <= 11 ? `55${digits}` : digits;
}

export function whatsappShareUrl(text: string, url: string): string {
  return `https://wa.me/?text=${encodeURIComponent(`${text}\n${url}`)}`;
}

export function whatsappContactUrl(phone: string, propertyName: string): string | null {
  const digits = whatsappDigits(phone);
  if (digits.length < 12) return null;
  const text = `Olá! Vi a visita virtual do imóvel "${propertyName}" e quero mais informações.`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

/** Copia com fallback para navegadores sem Clipboard API (ex.: http local). */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const area = document.createElement('textarea');
      area.value = text;
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      const ok = document.execCommand('copy');
      area.remove();
      return ok;
    } catch {
      return false;
    }
  }
}
