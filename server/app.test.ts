import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { createApp } from './app.js';
import { MemoryStore } from './store.js';

let server: Server;
let base: string;

beforeAll(async () => {
  server = createApp(new MemoryStore(), 'test-secret').listen(0);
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
  return { status: res.status, body };
}

const tour = {
  id: 'tour-1',
  name: 'Apartamento Aurora',
  description: '65 m²',
  rooms: [{ id: 'sala', name: 'Sala', image: '/demo/sala.svg', planX: 50, planY: 50, entryYaw: 0, planAngle: 0, hotspots: [] }],
  createdAt: 1,
  updatedAt: 1,
};

async function register(email: string) {
  const { status, body } = await call('/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      agencyName: 'Imobiliária Teste',
      name: 'Corretora Teste',
      email,
      password: 'senha-forte-1',
    }),
  });
  expect(status).toBe(201);
  return body.token as string;
}

describe('API Vistora360 — Fases 1, 2 e 3', () => {
  it('health responde ok', async () => {
    const { status, body } = await call('/health');
    expect(status).toBe(200);
    expect(body.status).toBe('ok');
  });

  it('cadastra imobiliária, loga e rejeita e-mail duplicado e senha errada', async () => {
    const token = await register('ana@imobiliaria.dev');
    expect(token).toBeTruthy();

    const dup = await call('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        agencyName: 'Outra',
        name: 'Ana',
        email: 'ana@imobiliaria.dev',
        password: 'senha-forte-1',
      }),
    });
    expect(dup.status).toBe(409);

    const wrong = await call('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'ana@imobiliaria.dev', password: 'errada-123' }),
    });
    expect(wrong.status).toBe(401);

    const me = await call('/auth/me', {}, token);
    expect(me.body.agency.name).toBe('Imobiliária Teste');
  });

  it('CRUD de imóveis isolado por imobiliária, com slug único', async () => {
    const tokenA = await register('a@imobiliaria.dev');
    const tokenB = await register('b@imobiliaria.dev');

    const created = await call(
      '/properties',
      { method: 'POST', body: JSON.stringify({ tour }) },
      tokenA,
    );
    expect(created.status).toBe(201);
    expect(created.body.property.slug).toBe('apartamento-aurora');
    expect(created.body.property.roomsCount).toBe(1);
    const id = created.body.property.id;

    const again = await call(
      '/properties',
      { method: 'POST', body: JSON.stringify({ tour }) },
      tokenA,
    );
    expect(again.body.property.slug).toBe('apartamento-aurora-2');

    // Outra imobiliária não vê nem apaga o imóvel alheio.
    expect((await call(`/properties/${id}`, {}, tokenB)).status).toBe(404);
    expect((await call(`/properties/${id}`, { method: 'DELETE' }, tokenB)).status).toBe(404);
    expect((await call('/properties', {}, tokenB)).body.properties).toHaveLength(0);

    const updated = await call(
      `/properties/${id}`,
      {
        method: 'PUT',
        body: JSON.stringify({ tour: { ...tour, name: 'Apartamento Aurora Reformado' }, status: 'published' }),
      },
      tokenA,
    );
    expect(updated.body.property.status).toBe('published');
    expect(updated.body.property.slug).toBe('apartamento-aurora-reformado');

    expect((await call(`/properties/${id}`, { method: 'DELETE' }, tokenA)).status).toBe(204);
    expect((await call('/properties', {}, tokenA)).body.properties).toHaveLength(1);
  });

  it('exige autenticação e valida o tour', async () => {
    expect((await call('/properties')).status).toBe(401);
    const token = await register('c@imobiliaria.dev');
    const invalid = await call(
      '/properties',
      { method: 'POST', body: JSON.stringify({ tour: { name: 'Sem cômodos' } }) },
      token,
    );
    expect(invalid.status).toBe(400);
  });

  it('publica, expõe tour público sem login e despublica', async () => {
    const token = await register('pub@imobiliaria.dev');
    const created = await call(
      '/properties',
      { method: 'POST', body: JSON.stringify({ tour: { ...tour, name: 'Casa Girassol' } }) },
      token,
    );
    const { id, slug } = created.body.property;
    expect(slug).toBe('casa-girassol');

    // Rascunho não aparece publicamente.
    expect((await call(`/public/tours/${slug}`)).status).toBe(404);

    const published = await call(`/properties/${id}/publish`, { method: 'POST' }, token);
    expect(published.status).toBe(200);
    expect(published.body.property.status).toBe('published');
    expect(published.body.property.publishedAt).toBeTruthy();

    const pub = await call(`/public/tours/${slug}`);
    expect(pub.status).toBe(200);
    expect(pub.body.property.name).toBe('Casa Girassol');
    expect(pub.body.property.tour.rooms).toHaveLength(1);
    expect(pub.body.agency.name).toBe('Imobiliária Teste');
    expect(pub.body.agency.contactEmail).toBe('pub@imobiliaria.dev');
    expect(pub.body.property.id).toBeUndefined();

    // Renomear publicado não muda o slug (link do anúncio continua valendo).
    const renamed = await call(
      `/properties/${id}`,
      { method: 'PUT', body: JSON.stringify({ tour: { ...tour, name: 'Casa Girassol Nova' } }) },
      token,
    );
    expect(renamed.body.property.slug).toBe('casa-girassol');
    expect((await call(`/public/tours/${slug}`)).status).toBe(200);

    const unpublished = await call(`/properties/${id}/unpublish`, { method: 'POST' }, token);
    expect(unpublished.body.property.status).toBe('draft');
    expect((await call(`/public/tours/${slug}`)).status).toBe(404);
  });

  it('não publica tour incompleto nem deixa outra imobiliária publicar', async () => {
    const tokenA = await register('dono@imobiliaria.dev');
    const tokenB = await register('outra@imobiliaria.dev');
    const created = await call(
      '/properties',
      {
        method: 'POST',
        body: JSON.stringify({
          tour: { ...tour, name: 'Sem Foto', rooms: [{ ...tour.rooms[0], image: '' }] },
        }),
      },
      tokenA,
    );
    const id = created.body.property.id;
    expect((await call(`/properties/${id}/publish`, { method: 'POST' }, tokenA)).status).toBe(422);
    expect((await call(`/properties/${id}/publish`, { method: 'POST' }, tokenB)).status).toBe(404);
    expect((await call(`/properties/${id}/publish`, { method: 'POST' })).status).toBe(401);
  });

  it('slug é global entre imobiliárias', async () => {
    const tokenA = await register('slug-a@imobiliaria.dev');
    const tokenB = await register('slug-b@imobiliaria.dev');
    const a = await call(
      '/properties',
      { method: 'POST', body: JSON.stringify({ tour: { ...tour, name: 'Loft Central' } }) },
      tokenA,
    );
    const b = await call(
      '/properties',
      { method: 'POST', body: JSON.stringify({ tour: { ...tour, name: 'Loft Central' } }) },
      tokenB,
    );
    expect(a.body.property.slug).toBe('loft-central');
    expect(b.body.property.slug).toBe('loft-central-2');
  });

  it('atualiza contato da imobiliária e reflete no tour público', async () => {
    const token = await register('contato@imobiliaria.dev');
    const patched = await call(
      '/agency',
      {
        method: 'PATCH',
        body: JSON.stringify({ contactPhone: '+55 42 98888-7777', contactEmail: 'Vendas@Imobiliaria.dev' }),
      },
      token,
    );
    expect(patched.status).toBe(200);
    expect(patched.body.agency.contactPhone).toBe('+55 42 98888-7777');
    expect(patched.body.agency.contactEmail).toBe('vendas@imobiliaria.dev');
    expect(
      (await call('/agency', { method: 'PATCH', body: JSON.stringify({ contactEmail: 'não-email' }) }, token)).status,
    ).toBe(400);
  });

  it('share traz metadados Open Graph e redireciona ao tour', async () => {
    const token = await register('share@imobiliaria.dev');
    const created = await call(
      '/properties',
      { method: 'POST', body: JSON.stringify({ tour: { ...tour, name: 'Casa <Share>' } }) },
      token,
    );
    const { id, slug } = created.body.property;
    await call(`/properties/${id}/publish`, { method: 'POST' }, token);
    const res = await fetch(`${base.replace('/api/v1', '')}/share/${slug}`);
    const html = await res.text();
    expect(res.status).toBe(200);
    expect(html).toContain('property="og:title"');
    expect(html).toContain('Casa &lt;Share&gt;');
    expect(html).toContain(`/tour/${slug}`);
    const missing = await fetch(`${base.replace('/api/v1', '')}/share/nao-existe`);
    expect(missing.status).toBe(404);
  });

  it('conta nova entra no Essencial em trial e vê planos/uso', async () => {
    const token = await register('plano@imobiliaria.dev');
    const plans = await call('/plans');
    expect(plans.status).toBe(200);
    expect(plans.body.plans).toHaveLength(3);

    const billing = await call('/billing', {}, token);
    expect(billing.status).toBe(200);
    expect(billing.body.plan.id).toBe('essencial');
    expect(billing.body.subscription.status).toBe('trial');
    expect(billing.body.usage).toEqual({ published: 0, limit: 5 });
    expect(billing.body.checkout).toEqual({
      provider: 'demo',
      configured: false,
      mode: 'demo',
    });
    expect((await call('/billing')).status).toBe(401);
  });

  it('limite do plano bloqueia publicar além do teto, com mensagem clara', async () => {
    const token = await register('limite@imobiliaria.dev');
    const ids: string[] = [];
    for (let i = 1; i <= 6; i++) {
      const created = await call(
        '/properties',
        { method: 'POST', body: JSON.stringify({ tour: { ...tour, name: `Casa ${i}` } }) },
        token,
      );
      ids.push(created.body.property.id);
    }
    for (const id of ids.slice(0, 5)) {
      expect((await call(`/properties/${id}/publish`, { method: 'POST' }, token)).status).toBe(200);
    }
    const blocked = await call(`/properties/${ids[5]}/publish`, { method: 'POST' }, token);
    expect(blocked.status).toBe(403);
    expect(blocked.body.code).toBe('PLAN_LIMIT_REACHED');
    expect(blocked.body.error).toContain('Limite do plano Essencial atingido: 5 imóveis publicados');
    expect(blocked.body.usage).toEqual({ published: 5, limit: 5 });

    // Republicar quem já está no ar não consome vaga nova.
    expect((await call(`/properties/${ids[0]}/publish`, { method: 'POST' }, token)).status).toBe(200);
    // Despublicar libera vaga.
    await call(`/properties/${ids[0]}/unpublish`, { method: 'POST' }, token);
    expect((await call(`/properties/${ids[5]}/publish`, { method: 'POST' }, token)).status).toBe(200);

    const billing = await call('/billing', {}, token);
    expect(billing.body.usage.published).toBe(5);
  });

  it('checkout em modo demonstração não muda o plano nem cobra', async () => {
    const token = await register('checkout@imobiliaria.dev');
    const checkout = await call(
      '/billing/checkout',
      { method: 'POST', body: JSON.stringify({ planId: 'profissional' }) },
      token,
    );
    expect(checkout.status).toBe(200);
    expect(checkout.body.mode).toBe('demo');
    expect(checkout.body.checkoutUrl).toBeNull();
    expect(checkout.body.message).toContain('nenhuma cobrança foi feita');

    const billing = await call('/billing', {}, token);
    expect(billing.body.plan.id).toBe('essencial');
    expect(
      (await call('/billing/checkout', { method: 'POST', body: JSON.stringify({ planId: 'x' }) }, token)).status,
    ).toBe(400);
  });

  it('cancelar agenda o fim da renovação sem derrubar o plano na hora', async () => {
    const token = await register('cancelar@imobiliaria.dev');
    const canceled = await call('/billing/cancel', { method: 'POST' }, token);
    expect(canceled.status).toBe(200);
    expect(canceled.body.subscription.cancelAtPeriodEnd).toBe(true);
    expect(canceled.body.message).toContain('não renova');
  });

  it('webhook sem provedor configurado não ativa plano nenhum', async () => {
    const token = await register('webhook@imobiliaria.dev');
    const res = await call('/billing/webhook/mercado-pago', {
      method: 'POST',
      body: JSON.stringify({ type: 'preapproval', data: { id: 'pre-fake' } }),
    });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ received: true, applied: false, mode: 'demo' });
    const billing = await call('/billing', {}, token);
    expect(billing.body.plan.id).toBe('essencial');
  });
});

describe('webhook confirmado no provedor ativa o plano', () => {
  it('preapproval autorizado no Mercado Pago vira assinatura ativa', async () => {
    const store = new MemoryStore();
    let agencyId = '';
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
        return { status: 'authorized', externalReference: `${agencyId}:profissional` };
      },
      async cancelSubscription() {},
    };
    const srv = createApp(store, 'test-secret', { billing: fakeProvider }).listen(0);
    const { port } = srv.address() as AddressInfo;
    const localBase = `http://127.0.0.1:${port}/api/v1`;
    try {
      const reg = await fetch(`${localBase}/auth/register`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          agencyName: 'Imobiliária Webhook',
          name: 'Ana',
          email: 'wh@imobiliaria.dev',
          password: 'senha-forte-1',
        }),
      }).then((r) => r.json()) as any;
      agencyId = reg.agency.id;
      const hook = await fetch(`${localBase}/billing/webhook/mercado-pago`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ type: 'preapproval', data: { id: 'pre-123' } }),
      }).then((r) => r.json()) as any;
      expect(hook).toMatchObject({ received: true, applied: true });
      const billing = await fetch(`${localBase}/billing`, {
        headers: { authorization: `Bearer ${reg.token}` },
      }).then((r) => r.json()) as any;
      expect(billing.plan.id).toBe('profissional');
      expect(billing.subscription.status).toBe('active');
      expect(billing.subscription.provider).toBe('mercado_pago');
      expect(billing.usage.limit).toBe(20);
    } finally {
      srv.close();
    }
  });
});
