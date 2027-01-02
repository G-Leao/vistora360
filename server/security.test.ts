import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import jwt from 'jsonwebtoken';
import { createApp } from './app.js';
import { MemoryStore } from './store.js';
import { isMercadoPagoCheckoutUrl } from './security.js';
import { subscriptionAllowsPublishing, trialSubscription } from './plans.js';

const SECRET = 'segredo-de-teste-com-mais-de-32-caracteres';
let server: Server;
let base: string;
let store: MemoryStore;

beforeAll(async () => {
  store = new MemoryStore();
  server = createApp(store, SECRET, {
    publicWebUrl: 'https://vistora360.vercel.app',
    rateLimits: { auth: 5, lead: 5 },
  }).listen(0);
  const { port } = server.address() as AddressInfo;
  base = `http://127.0.0.1:${port}/api/v1`;
});

afterAll(() => server.close());

async function call(path: string, init: RequestInit = {}, token?: string) {
  const res = await fetch(`${base}${path}`, {
    ...init,
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...init.headers,
    },
  });
  const body = (res.status === 204 ? null : await res.json().catch(() => null)) as any;
  return { status: res.status, body, headers: res.headers };
}

const tour = {
  id: 'tour-1',
  name: 'Apartamento Aurora',
  rooms: [
    {
      id: 'sala',
      name: 'Sala',
      image: '/demo/sala.svg',
      planX: 50,
      planY: 50,
      entryYaw: 0,
      planAngle: 0,
      hotspots: [],
    },
  ],
  createdAt: 1,
  updatedAt: 1,
};

async function register(email: string, extra: Record<string, unknown> = {}) {
  const { status, body } = await call('/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      agencyName: 'Imobiliária Teste',
      name: 'Corretora Teste',
      email,
      password: 'senha-forte-1',
      ...extra,
    }),
  });
  expect(status).toBe(201);
  return body as { token: string; agency: { id: string; subscription: { planId: string } } };
}

describe('auditoria de segurança', () => {
  it('não existe rota /admin e cabeçalhos de segurança vão na resposta', async () => {
    const admin = await call('/admin');
    expect(admin.status).toBe(404);
    const health = await call('/health');
    expect(health.headers.get('x-content-type-options')).toBe('nosniff');
    expect(health.headers.get('x-frame-options')).toBe('DENY');
    expect(health.headers.get('content-security-policy')).toContain("default-src 'none'");
    expect(health.body.database).toBe(true);
  });

  it('CORS só libera origem conhecida', async () => {
    const evil = await fetch(`${base}/health`, { headers: { origin: 'https://evil.example' } });
    expect(evil.headers.get('access-control-allow-origin')).toBeNull();
    const good = await fetch(`${base}/health`, {
      headers: { origin: 'https://vistora360.vercel.app' },
    });
    expect(good.headers.get('access-control-allow-origin')).toBe('https://vistora360.vercel.app');
  });

  it('cadastro não aceita virar admin nem plano premium por campo extra', async () => {
    const body = await register('mass@imobiliaria.dev', {
      role: 'admin',
      isAdmin: true,
      planId: 'imobiliaria',
      subscription: { planId: 'imobiliaria', status: 'active' },
    });
    expect(body.agency.subscription.planId).toBe('essencial');
    const billing = await call('/billing', {}, body.token);
    expect(billing.body.plan.id).toBe('essencial');
    expect(billing.body.subscription.status).toBe('trial');
  });

  it('token adulterado, sem assinatura e de usuário excluído são recusados', async () => {
    const { token, agency } = await register('token@imobiliaria.dev');
    const [head, payload] = token.split('.');
    const tampered = `${head}.${payload}.assinatura-falsa`;
    expect((await call('/properties', {}, tampered)).status).toBe(401);

    const noneToken = jwt.sign(
      { sub: 'x', agencyId: agency.id },
      '',
      { algorithm: 'none' as never, issuer: 'vistora360-api', audience: 'vistora360-painel' },
    );
    expect((await call('/properties', {}, noneToken)).status).toBe(401);

    const wrongSecret = jwt.sign({ sub: 'x', agencyId: agency.id }, 'outro-segredo', {
      algorithm: 'HS256',
      issuer: 'vistora360-api',
      audience: 'vistora360-painel',
    });
    expect((await call('/properties', {}, wrongSecret)).status).toBe(401);

    // Usuário excluído: o token antigo deixa de valer na hora.
    const me = await call('/auth/me', {}, token);
    store.users.delete(me.body.user.id);
    expect((await call('/properties', {}, token)).status).toBe(401);
  });

  it('IDOR: outra imobiliária não lê, edita, exclui imóvel nem lead alheio', async () => {
    const dona = await register('dona@imobiliaria.dev');
    const outra = await register('outra@imobiliaria.dev');
    const created = await call(
      '/properties',
      { method: 'POST', body: JSON.stringify({ tour, status: 'published' }) },
      dona.token,
    );
    const propertyId = created.body.property.id;
    const slug = created.body.property.slug;

    expect((await call(`/properties/${propertyId}`, {}, outra.token)).status).toBe(404);
    expect(
      (
        await call(
          `/properties/${propertyId}`,
          { method: 'PUT', body: JSON.stringify({ tour }) },
          outra.token,
        )
      ).status,
    ).toBe(404);
    expect(
      (await call(`/properties/${propertyId}`, { method: 'DELETE' }, outra.token)).status,
    ).toBe(404);
    expect(
      (await call(`/properties/${propertyId}/publish`, { method: 'POST' }, outra.token)).status,
    ).toBe(404);

    const lead = await call(`/public/tours/${slug}/leads`, {
      method: 'POST',
      body: JSON.stringify({
        name: '<script>alert(1)</script>',
        phone: '42999887766',
        consent: true,
      }),
    });
    expect(lead.status).toBe(201);
    const leads = await call('/leads', {}, dona.token);
    expect(leads.body.leads[0].consentAt).toBeTruthy();
    expect(leads.body.leads[0].consentVersion).toBe('2027-01-01');
    const leadId = leads.body.leads[0].id;
    expect((await call(`/leads/${leadId}`, { method: 'DELETE' }, outra.token)).status).toBe(404);
    expect((await call('/leads', {}, outra.token)).body.leads).toHaveLength(0);
    // A dona exclui o próprio lead (direito de eliminação).
    expect((await call(`/leads/${leadId}`, { method: 'DELETE' }, dona.token)).status).toBe(204);
  });

  it('tour com script em imagem ou campo extra é recusado; negativo também', async () => {
    const { token } = await register('xss@imobiliaria.dev');
    const evilTour = {
      ...tour,
      rooms: [{ ...tour.rooms[0], image: 'javascript:alert(1)' }],
    };
    expect(
      (await call('/properties', { method: 'POST', body: JSON.stringify({ tour: evilTour }) }, token))
        .status,
    ).toBe(400);
    const htmlTour = {
      ...tour,
      rooms: [{ ...tour.rooms[0], image: 'data:text/html,<script>alert(1)</script>' }],
    };
    expect(
      (await call('/properties', { method: 'POST', body: JSON.stringify({ tour: htmlTour }) }, token))
        .status,
    ).toBe(400);
    const negative = {
      ...tour,
      rooms: [{ ...tour.rooms[0], planX: -50 }],
    };
    expect(
      (await call('/properties', { method: 'POST', body: JSON.stringify({ tour: negative }) }, token))
        .status,
    ).toBe(400);
  });

  it('preço do navegador, cupom inventado e quantidade negativa não mudam o checkout demo', async () => {
    const { token } = await register('preco@imobiliaria.dev');
    const checkout = await call(
      '/billing/checkout',
      {
        method: 'POST',
        body: JSON.stringify({
          planId: 'profissional',
          priceCents: 1,
          transaction_amount: 0.01,
          coupon: 'GRATIS100',
          quantity: -3,
        }),
      },
      token,
    );
    expect(checkout.status).toBe(200);
    expect(checkout.body.mode).toBe('demo');
    expect(checkout.body.checkoutUrl).toBeNull();
    const billing = await call('/billing', {}, token);
    expect(billing.body.plan.id).toBe('essencial');
    expect(billing.body.plans.find((p: any) => p.id === 'profissional').priceCents).toBe(11990);
  });

  it('rate limit segura força bruta no login', async () => {
    await register('bruta@imobiliaria.dev');
    let last = 0;
    for (let i = 0; i < 8; i += 1) {
      const res = await call('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: 'bruta@imobiliaria.dev', password: `errada-${i}` }),
      });
      last = res.status;
    }
    expect(last).toBe(429);
  });

  it('exportar e excluir a conta: senha errada não exclui, certa apaga tudo', async () => {
    const { token } = await register('excluir@imobiliaria.dev');
    await call('/properties', { method: 'POST', body: JSON.stringify({ tour }) }, token);

    const exported = await call('/auth/export', {}, token);
    expect(exported.status).toBe(200);
    expect(exported.body.user.email).toBe('excluir@imobiliaria.dev');
    expect(exported.body.properties).toHaveLength(1);
    expect(JSON.stringify(exported.body)).not.toContain('passwordHash');

    const wrong = await call(
      '/auth/account',
      { method: 'DELETE', body: JSON.stringify({ password: 'senha-errada-1' }) },
      token,
    );
    expect(wrong.status).toBe(401);
    expect((await call('/properties', {}, token)).status).toBe(200);

    const deleted = await call(
      '/auth/account',
      { method: 'DELETE', body: JSON.stringify({ password: 'senha-forte-1' }) },
      token,
    );
    expect(deleted.status).toBe(204);
    expect((await call('/properties', {}, token)).status).toBe(401);
  });

  it('retenção apaga evento e lead vencidos, mantém os recentes', async () => {
    const local = new MemoryStore();
    const agency = await local.createAgency('Retenção', null);
    const property = await local.createProperty({
      agencyId: agency.id,
      name: 'Casa',
      description: null,
      status: 'draft',
      slug: 'casa-retencao',
      tour,
    });
    const oldEvent = await local.createVisitEvent({
      agencyId: agency.id,
      propertyId: property.id,
      type: 'view',
      sessionId: 'sessao-antiga',
      roomId: null,
      roomName: null,
      source: 'direto',
      durationSeconds: null,
    });
    oldEvent.createdAt = '2025-01-01T00:00:00.000Z';
    const oldLead = await local.createLead({
      agencyId: agency.id,
      propertyId: property.id,
      name: 'Lead Antigo',
      phone: '42999887766',
      email: null,
      message: null,
      source: 'direto',
      consentAt: null,
      consentVersion: null,
    });
    oldLead.createdAt = '2024-01-01T00:00:00.000Z';
    const result = await local.purgeExpired({
      eventsBefore: new Date('2026-07-01T00:00:00.000Z'),
      leadsBefore: new Date('2025-01-01T00:00:00.000Z'),
    });
    expect(result).toEqual({ events: 1, leads: 1 });
  });

  it('assinatura ativa vencida não publica; link de checkout só do Mercado Pago', () => {
    const expired = {
      ...trialSubscription(new Date('2026-01-01T00:00:00Z')),
      status: 'active' as const,
      currentPeriodEnd: '2026-02-01T00:00:00.000Z',
    };
    expect(subscriptionAllowsPublishing(expired, new Date('2026-03-01T00:00:00Z'))).toBe(false);
    expect(isMercadoPagoCheckoutUrl('https://www.mercadopago.com.br/checkout/x')).toBe(true);
    expect(isMercadoPagoCheckoutUrl('https://mercadopago.com.br.evil.example/x')).toBe(false);
    expect(isMercadoPagoCheckoutUrl('http://www.mercadopago.com.br/checkout/x')).toBe(false);
    expect(isMercadoPagoCheckoutUrl('javascript:alert(1)')).toBe(false);
  });
});

describe('webhook e cancelamento no provedor', () => {
  it('replay não estende período, valor adulterado não ativa e cancelar chama o provedor', async () => {
    const localStore = new MemoryStore();
    let agencyId = '';
    let cancelledId = '';
    let amount = 119.9;
    const fakeProvider = {
      name: 'mercado_pago',
      configured: true,
      async createCheckout() {
        return {
          mode: 'mercado_pago' as const,
          checkoutUrl: 'https://www.mercadopago.com.br/checkout/x',
          planId: 'profissional',
          message: 'ok',
        };
      },
      async fetchSubscription() {
        return {
          status: 'authorized',
          externalReference: `${agencyId}:profissional`,
          transactionAmount: amount,
          currencyId: 'BRL',
          nextPaymentDate: '2027-02-01T00:00:00.000Z',
        };
      },
      async cancelSubscription(id: string) {
        cancelledId = id;
      },
    };
    const srv = createApp(localStore, SECRET, {
      billing: fakeProvider,
      publicWebUrl: 'https://vistora360.vercel.app',
    }).listen(0);
    const { port } = srv.address() as AddressInfo;
    const localBase = `http://127.0.0.1:${port}/api/v1`;
    const post = async (path: string, body: unknown, token?: string) => {
      const res = await fetch(`${localBase}${path}`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          ...(token ? { authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(body),
      });
      return { status: res.status, body: (await res.json().catch(() => null)) as any };
    };
    try {
      const reg = await post('/auth/register', {
        agencyName: 'Imobiliária Webhook Seguro',
        name: 'Ana',
        email: 'wh-seguro@imobiliaria.dev',
        password: 'senha-forte-1',
      });
      agencyId = reg.body.agency.id;
      const token = reg.body.token as string;

      // Valor adulterado (R$ 1,00 pelo Profissional) não ativa.
      amount = 1;
      const forged = await post('/billing/webhook/mercado-pago', { data: { id: 'pre-9' } });
      expect(forged.body.applied).toBe(false);

      amount = 119.9;
      const first = await post('/billing/webhook/mercado-pago', { data: { id: 'pre-9' } });
      expect(first.body.applied).toBe(true);
      const replay = await post('/billing/webhook/mercado-pago', { data: { id: 'pre-9' } });
      expect(replay.body.applied).toBe(true);

      const billingRes = await fetch(`${localBase}/billing`, {
        headers: { authorization: `Bearer ${token}` },
      });
      const billing = (await billingRes.json()) as any;
      expect(billing.subscription.currentPeriodEnd).toBe('2027-02-01T00:00:00.000Z');

      const canceled = await post('/billing/cancel', {}, token);
      expect(canceled.status).toBe(200);
      expect(cancelledId).toBe('pre-9');
      expect(canceled.body.subscription.cancelAtPeriodEnd).toBe(true);
    } finally {
      srv.close();
    }
  });
});
