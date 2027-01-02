import type { NextFunction, Request, Response } from 'express';

/** Cabeçalhos de segurança da API e da página de compartilhamento. */
export function securityHeaders(_req: Request, res: Response, next: NextFunction) {
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
    'Cross-Origin-Resource-Policy': 'same-site',
    'Content-Security-Policy': "default-src 'none'; base-uri 'none'; frame-ancestors 'none'",
    'Cache-Control': 'no-store',
  });
  next();
}

export interface RateLimitOptions {
  windowMs: number;
  max: number;
  key?: (req: Request) => string;
}

/**
 * Limitador em memória, por instância da API. Suficiente para o piloto de
 * instância única; com várias instâncias, o limite passa a ser por instância
 * e deve migrar para um armazenamento compartilhado.
 */
export function rateLimit(options: RateLimitOptions) {
  const hits = new Map<string, { count: number; resetAt: number }>();
  return (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();
    if (hits.size > 10_000) {
      for (const [key, entry] of hits) if (entry.resetAt <= now) hits.delete(key);
    }
    const key = options.key?.(req) ?? req.ip ?? 'desconhecido';
    const entry = hits.get(key);
    if (!entry || entry.resetAt <= now) {
      hits.set(key, { count: 1, resetAt: now + options.windowMs });
      return next();
    }
    entry.count += 1;
    if (entry.count > options.max) {
      res.set('Retry-After', String(Math.max(1, Math.ceil((entry.resetAt - now) / 1000))));
      return res
        .status(429)
        .json({ error: 'Muitas tentativas em pouco tempo. Aguarde e tente novamente.' });
    }
    return next();
  };
}

/** Só aceita link de checkout HTTPS de domínio do Mercado Pago. */
export function isMercadoPagoCheckoutUrl(raw: string | null | undefined): boolean {
  if (!raw) return false;
  try {
    const url = new URL(raw);
    return (
      url.protocol === 'https:' &&
      (url.hostname === 'mercadopago.com.br' ||
        url.hostname.endsWith('.mercadopago.com.br') ||
        url.hostname === 'mercadopago.com' ||
        url.hostname.endsWith('.mercadopago.com'))
    );
  } catch {
    return false;
  }
}
