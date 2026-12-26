import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { cleanSource, createApp, validPhone } from './app.js';
import { summarizeMetrics } from './metrics.js';
import { MemoryStore, type PropertyRecord } from './store.js';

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
  name: 'Casa Métricas',
  description: '80 m²',
  rooms: [
    { id: 'sala', name: 'Sala', image: '/demo/sala.svg', planX: 50, planY: 50, entryYaw: 0, planAngle: 0, hotspots: [] },
    { id: 'quarto', name: 'Quarto', image: '/demo/quarto.svg', planX: 70, planY: 30, entryYaw: 0, planAngle: 0, hotspots: [] },
  ],
  createdAt: 1,
  updatedAt: 1,
};

async function publishedProperty(email: string, name = 'Casa Métricas') {
  const reg = await call('/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      agencyName: 'Imobiliária Métricas',
      name: 'Corretora',
      email,
      password: 'senha-forte-1',
    }),
  });
  expect(reg.status).toBe(201);
  const token = reg.body.token as string;
  const created = await call(
    '/properties',
    { method: 'POST', body: JSON.stringify({ tour: { ...tour, name } }) },
    token,
  );
  const { id, slug } = created.body.property;
  await call(`/properties/${id}/publish`, { method: 'POST' }, token);
  return { token, id, slug };
}

describe('Fase 4 — visita vira lead e aparece nas métricas', () => {
  it('fluxo completo: visita, cômodos, WhatsApp, lead, painel', async () => {
    const { token, id, slug } = await publishedProperty('fluxo@imobiliaria.dev');

    // Visitante chega pelo Instagram e abre o tour.
    const view = await call(`/public/tours/${slug}/events`, {
      method: 'POST',
      body: JSON.stringify({ type: 'view', sessionId: 'sessao-visitante-1', source: 'instagram' }),
    });
    expect(view.status).toBe(201);
    expect(view.body.recorded).toBe(true);

    // Recarregar na mesma sessão não conta visita nova.
    const reload = await call(`/public/tours/${slug}/events`, {
      method: 'POST',
      body: JSON.stringify({ type: 'view', sessionId: 'sessao-visitante-1', source: 'instagram' }),
    });
    expect(reload.body).toMatchObject({ recorded: false, deduplicated: true });

    // Anda pelos cômodos, clica no WhatsApp e fica 90 segundos.
    for (const roomId of ['sala', 'quarto', 'sala']) {
      const room = await call(`/public/tours/${slug}/events`, {
        method: 'POST',
        body: JSON.stringify({ type: 'room', sessionId: 'sessao-visitante-1', roomId }),
      });
      expect(room.status).toBe(201);
    }
    await call(`/public/tours/${slug}/events`, {
      method: 'POST',
      body: JSON.stringify({ type: 'whatsapp_click', sessionId: 'sessao-visitante-1' }),
    });
    await call(`/public/tours/${slug}/events`, {
      method: 'POST',
      body: JSON.stringify({
        type: 'duration',
        sessionId: 'sessao-visitante-1',
        durationSeconds: 90,
      }),
    });

    // Outro visitante, direto pelo link do anúncio.
    await call(`/public/tours/${slug}/events`, {
      method: 'POST',
      body: JSON.stringify({ type: 'view', sessionId: 'sessao-visitante-2' }),
    });

    // O primeiro visitante deixa o interesse no formulário.
    const lead = await call(`/public/tours/${slug}/leads`, {
      method: 'POST',
      body: JSON.stringify({
        name: 'Maria Interessada',
        phone: '(42) 99988-7766',
        email: 'Maria@Exemplo.com',
        message: 'Quero agendar a visita presencial.',
        source: 'instagram',
        sessionId: 'sessao-visitante-1',
        consent: true,
      }),
    });
    expect(lead.status).toBe(201);
    expect(lead.body.received).toBe(true);

    // Métricas do painel refletem a visita e o lead.
    const metrics = await call('/metrics', {}, token);
    expect(metrics.status).toBe(200);
    expect(metrics.body.totals).toMatchObject({
      visits: 2,
      uniqueVisitors: 2,
      roomViews: 3,
      whatsappClicks: 1,
      leads: 1,
      conversionRate: 50,
      avgDurationSeconds: 90,
    });
    const propertyMetrics = metrics.body.properties.find((p: any) => p.propertyId === id);
    expect(propertyMetrics.topRooms[0]).toMatchObject({ roomName: 'Sala', views: 2 });
    expect(propertyMetrics.sources).toContainEqual({ source: 'instagram', visits: 1 });
    expect(propertyMetrics.sources).toContainEqual({ source: 'direto', visits: 1 });
    expect(propertyMetrics.lastVisitAt).toBeTruthy();

    const single = await call(`/properties/${id}/metrics`, {}, token);
    expect(single.body.metrics.visits).toBe(2);

    // Caixa de leads com o contato e o imóvel de origem.
    const leads = await call('/leads', {}, token);
    expect(leads.body.leads).toHaveLength(1);
    expect(leads.body.leads[0]).toMatchObject({
      name: 'Maria Interessada',
      phone: '(42) 99988-7766',
      email: 'maria@exemplo.com',
      propertyName: 'Casa Métricas',
      propertySlug: slug,
      status: 'new',
      source: 'instagram',
    });

    // Marcar como contatado.
    const patched = await call(
      `/leads/${leads.body.leads[0].id}`,
      { method: 'PATCH', body: JSON.stringify({ status: 'contacted' }) },
      token,
    );
    expect(patched.body.lead.status).toBe('contacted');
  });

  it('valida lead: telefone, consentimento, isca anti-spam e duplicado', async () => {
    const { token, slug } = await publishedProperty('validacao@imobiliaria.dev', 'Casa Validação');

    const badPhone = await call(`/public/tours/${slug}/leads`, {
      method: 'POST',
      body: JSON.stringify({ name: 'João', phone: '123', consent: true }),
    });
    expect(badPhone.status).toBe(400);

    const noConsent = await call(`/public/tours/${slug}/leads`, {
      method: 'POST',
      body: JSON.stringify({ name: 'João Silva', phone: '42999887766', consent: false }),
    });
    expect(noConsent.status).toBe(400);

    const badEmail = await call(`/public/tours/${slug}/leads`, {
      method: 'POST',
      body: JSON.stringify({
        name: 'João Silva',
        phone: '42999887766',
        email: 'não-email',
        consent: true,
      }),
    });
    expect(badEmail.status).toBe(400);

    // Robô que preenche a isca recebe "sucesso", mas nada é guardado.
    const spam = await call(`/public/tours/${slug}/leads`, {
      method: 'POST',
      body: JSON.stringify({
        name: 'Robô Spam',
        phone: '42999887766',
        consent: true,
        website: 'http://spam.exemplo',
      }),
    });
    expect(spam.status).toBe(201);
    expect((await call('/leads', {}, token)).body.leads).toHaveLength(0);

    const ok = {
      name: 'João Silva',
      phone: '(42) 99988-7766',
      consent: true,
    };
    expect(
      (await call(`/public/tours/${slug}/leads`, { method: 'POST', body: JSON.stringify(ok) }))
        .status,
    ).toBe(201);
    const duplicate = await call(`/public/tours/${slug}/leads`, {
      method: 'POST',
      body: JSON.stringify({ ...ok, phone: '42999887766' }),
    });
    expect(duplicate.body).toMatchObject({ received: true, deduplicated: true });
    expect((await call('/leads', {}, token)).body.leads).toHaveLength(1);
  });

  it('rascunho e slug inexistente não registram visita nem lead', async () => {
    const reg = await call('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        agencyName: 'Imobiliária Rascunho',
        name: 'Corretora',
        email: 'rascunho@imobiliaria.dev',
        password: 'senha-forte-1',
      }),
    });
    const token = reg.body.token as string;
    const created = await call(
      '/properties',
      { method: 'POST', body: JSON.stringify({ tour: { ...tour, name: 'Casa Rascunho' } }) },
      token,
    );
    const { slug } = created.body.property;

    const event = await call(`/public/tours/${slug}/events`, {
      method: 'POST',
      body: JSON.stringify({ type: 'view', sessionId: 'sessao-rascunho-1' }),
    });
    expect(event.status).toBe(404);
    const lead = await call(`/public/tours/${slug}/leads`, {
      method: 'POST',
      body: JSON.stringify({ name: 'Alguém', phone: '42999887766', consent: true }),
    });
    expect(lead.status).toBe(404);
    expect(
      (
        await call('/public/tours/nao-existe/events', {
          method: 'POST',
          body: JSON.stringify({ type: 'view', sessionId: 'sessao-rascunho-1' }),
        })
      ).status,
    ).toBe(404);

    const metrics = await call('/metrics', {}, token);
    expect(metrics.body.totals.visits).toBe(0);
    expect(metrics.body.properties[0]).toMatchObject({ visits: 0, leads: 0 });
  });

  it('métricas e leads são isolados por imobiliária e exigem login', async () => {
    const dono = await publishedProperty('dono-metricas@imobiliaria.dev', 'Casa do Dono');
    await call(`/public/tours/${dono.slug}/events`, {
      method: 'POST',
      body: JSON.stringify({ type: 'view', sessionId: 'sessao-dono-0001' }),
    });
    await call(`/public/tours/${dono.slug}/leads`, {
      method: 'POST',
      body: JSON.stringify({ name: 'Lead do Dono', phone: '42999887766', consent: true }),
    });

    const outra = await publishedProperty('outra-metricas@imobiliaria.dev', 'Casa da Outra');
    const metricsOutra = await call('/metrics', {}, outra.token);
    expect(metricsOutra.body.totals).toMatchObject({ visits: 0, leads: 0 });
    expect((await call('/leads', {}, outra.token)).body.leads).toHaveLength(0);
    expect((await call(`/properties/${dono.id}/metrics`, {}, outra.token)).status).toBe(404);

    const leadsDono = await call('/leads', {}, dono.token);
    const leadId = leadsDono.body.leads[0].id;
    expect(
      (
        await call(
          `/leads/${leadId}`,
          { method: 'PATCH', body: JSON.stringify({ status: 'archived' }) },
          outra.token,
        )
      ).status,
    ).toBe(404);

    expect((await call('/metrics')).status).toBe(401);
    expect((await call('/leads')).status).toBe(401);
  });

  it('evento inválido e cômodo inexistente são recusados', async () => {
    const { slug } = await publishedProperty('evento@imobiliaria.dev', 'Casa Evento');
    expect(
      (
        await call(`/public/tours/${slug}/events`, {
          method: 'POST',
          body: JSON.stringify({ type: 'clique', sessionId: 'sessao-evento-1' }),
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await call(`/public/tours/${slug}/events`, {
          method: 'POST',
          body: JSON.stringify({ type: 'room', sessionId: 'sessao-evento-1', roomId: 'porao' }),
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await call(`/public/tours/${slug}/events`, {
          method: 'POST',
          body: JSON.stringify({ type: 'view', sessionId: 'curta' }),
        })
      ).status,
    ).toBe(400);
  });
});

describe('agregação e validações puras', () => {
  it('cleanSource normaliza origem e validPhone aceita formatos brasileiros', () => {
    expect(cleanSource('Instagram')).toBe('instagram');
    expect(cleanSource('https://www.google.com/search?q=x')).toBe('www.google.com');
    expect(cleanSource('')).toBe('direto');
    expect(cleanSource(undefined)).toBe('direto');
    expect(validPhone('(42) 99988-7766')).toBe(true);
    expect(validPhone('+55 42 99988-7766')).toBe(true);
    expect(validPhone('42 3222-1100')).toBe(true);
    expect(validPhone('99988-7766')).toBe(false);
    expect(validPhone('+1 555 123 4567')).toBe(false);
  });

  it('summarizeMetrics sem eventos devolve zeros e duração nula', () => {
    const property = {
      id: 'p1',
      agencyId: 'a1',
      name: 'Casa Zero',
      description: null,
      status: 'published',
      slug: 'casa-zero',
      tour,
      publishedAt: null,
      createdAt: '2026-12-26T00:00:00.000Z',
      updatedAt: '2026-12-26T00:00:00.000Z',
    } satisfies PropertyRecord;
    const summary = summarizeMetrics([property], [], []);
    expect(summary.totals).toMatchObject({
      visits: 0,
      leads: 0,
      conversionRate: 0,
      avgDurationSeconds: null,
    });
    expect(summary.properties[0].topRooms).toEqual([]);
  });
});
