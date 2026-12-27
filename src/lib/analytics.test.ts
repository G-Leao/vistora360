import { describe, expect, it } from 'vitest';
import { formatDuration, parseSource } from './analytics';

describe('origem da visita', () => {
  it('utm_source do anúncio manda na origem', () => {
    expect(parseSource('?utm_source=Instagram&utm_medium=anuncio', 'https://google.com/')).toBe(
      'instagram',
    );
  });

  it('sem utm, usa o domínio de referência', () => {
    expect(parseSource('', 'https://www.google.com/search?q=imovel')).toBe('www.google.com');
  });

  it('sem utm nem referência, é acesso direto', () => {
    expect(parseSource('', '')).toBe('direto');
    expect(parseSource('?utm_source=', 'não é url')).toBe('direto');
  });
});

describe('tempo de permanência', () => {
  it('formata segundos e minutos', () => {
    expect(formatDuration(null)).toBe('—');
    expect(formatDuration(45)).toBe('45s');
    expect(formatDuration(90)).toBe('1min 30s');
    expect(formatDuration(120)).toBe('2min');
  });
});
