import { describe, expect, it } from 'vitest';
import {
  publicTourUrl,
  whatsappContactUrl,
  whatsappDigits,
  whatsappShareUrl,
} from './share';

describe('links públicos e compartilhamento', () => {
  it('monta a URL pública do tour', () => {
    expect(publicTourUrl('apartamento-aurora', 'https://vistora360.vercel.app/')).toBe(
      'https://vistora360.vercel.app/tour/apartamento-aurora',
    );
  });

  it('normaliza telefone brasileiro para WhatsApp', () => {
    expect(whatsappDigits('(42) 99986-9526')).toBe('5542999869526');
    expect(whatsappDigits('+55 42 99986-9526')).toBe('5542999869526');
    expect(whatsappDigits('')).toBe('');
  });

  it('monta link de compartilhar e de contato', () => {
    expect(whatsappShareUrl('Visite em 360°', 'https://x.dev/tour/a')).toContain(
      'https://wa.me/?text=',
    );
    const contact = whatsappContactUrl('(42) 99986-9526', 'Apartamento Aurora');
    expect(contact).toContain('https://wa.me/5542999869526?text=');
    expect(contact).toContain(encodeURIComponent('Apartamento Aurora'));
    expect(whatsappContactUrl('123', 'Casa')).toBeNull();
  });
});
