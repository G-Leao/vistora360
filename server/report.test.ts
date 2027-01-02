import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { createApp } from './app.js';
import { summarizeMetrics } from './metrics.js';
import {
  dailySeries,
  dayKey,
  leadsToCsv,
  parseMetricsPeriod,
  periodStart,
} from './report.js';
import { MemoryStore, type Lead, type PropertyRecord, type VisitEvent } from './store.js';

const property = {
  id: 'p1',
  agencyId: 'a1',
  name: 'Casa Relatório',
  description: null,
  status: 'published',
  slug: 'casa-relatorio',
  tour: { id: 't1', name: 'Casa Relatório', rooms: [] },
  publishedAt: null,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
} satisfies PropertyRecord;

function view(id: string, createdAt: string): VisitEvent {
  return {
    id,
    agencyId: 'a1',
    propertyId: 'p1',
    type: 'view',
    sessionId: `sessao-${id}`,
    roomId: null,
    roomName: null,
    source: 'instagram',
    durationSeconds: null,
    createdAt,
  };
}

function lead(id: string, createdAt: string, patch: Partial<Lead> = {}): Lead {
  return {
    id,
    agencyId: 'a1',
    propertyId: 'p1',
    name: 'Maria Silva',
    phone: '42999887766',
    email: 'maria@exemplo.com',
    message: 'Quero visitar no sábado.',
    source: 'instagram',
    status: 'new',
    consentAt: null,
    consentVersion: null,
    createdAt,
    updatedAt: createdAt,
    ...patch,
  };
}

// Meio-dia em São Paulo do dia 27/12/2026.
const now = new Date('2026-12-27T15:00:00.000Z');

describe('relatório por período', () => {
  it('parseMetricsPeriod aceita as janelas e recusa valor desconhecido', () => {
    expect(parseMetricsPeriod(undefined)).toBe('all');
    expect(parseMetricsPeriod('7d')).toBe('7d');
    expect(parseMetricsPeriod('30d')).toBe('30d');
    expect(parseMetricsPeriod('90d')).toBe('90d');
    expect(parseMetricsPeriod('1y')).toBeNull();
    expect(parseMetricsPeriod(7)).toBeNull();
  });

  it('a janela de 7 dias começa na meia-noite de São Paulo de 6 dias atrás', () => {
    expect(periodStart('7d', now)?.toISOString()).toBe('2026-12-21T03:00:00.000Z');
    expect(periodStart('30d', now)?.toISOString()).toBe('2026-11-28T03:00:00.000Z');
    expect(periodStart('all', now)).toBeNull();
    // 22h em São Paulo ainda é o mesmo dia, mesmo já sendo o dia seguinte em UTC.
    expect(dayKey(new Date('2026-12-28T01:00:00.000Z'))).toBe('2026-12-27');
  });

  it('totais, imóveis e série diária contam só a janela escolhida', () => {
    const events = [
      view('antiga', '2026-11-01T15:00:00.000Z'),
      view('semana-passada', '2026-12-20T15:00:00.000Z'),
      view('ontem', '2026-12-26T15:00:00.000Z'),
      view('hoje', '2026-12-27T14:00:00.000Z'),
    ];
    const leads = [
      lead('lead-antigo', '2026-11-02T15:00:00.000Z'),
      lead('lead-hoje', '2026-12-27T14:30:00.000Z'),
    ];

    const semana = summarizeMetrics([property], events, leads, { period: '7d', now });
    expect(semana.period).toBe('7d');
    expect(semana.totals).toMatchObject({ visits: 2, leads: 1, conversionRate: 50 });
    expect(semana.properties[0].visits).toBe(2);
    expect(semana.daily).toHaveLength(7);
    expect(semana.daily[0]).toEqual({ date: '2026-12-21', visits: 0, leads: 0 });
    expect(semana.daily.at(-1)).toEqual({ date: '2026-12-27', visits: 1, leads: 1 });

    const mes = summarizeMetrics([property], events, leads, { period: '30d', now });
    expect(mes.totals).toMatchObject({ visits: 3, leads: 1 });
    expect(mes.daily).toHaveLength(30);

    const tudo = summarizeMetrics([property], events, leads, { period: 'all', now });
    expect(tudo.totals).toMatchObject({ visits: 4, leads: 2 });
    expect(tudo.since).toBeNull();
  });

  it('série do histórico todo começa no primeiro registro e para em 90 dias', () => {
    const antiga = dailySeries([view('velha', '2025-01-01T15:00:00.000Z')], [], 'all', now);
    expect(antiga).toHaveLength(90);
    expect(antiga.at(-1)?.date).toBe('2026-12-27');
    expect(dailySeries([], [], 'all', now)).toEqual([]);
  });
});

describe('exportação de leads em CSV', () => {
  it('gera planilha em português com BOM, ponto e vírgula e data local', () => {
    const csv = leadsToCsv(
      [lead('l1', '2026-12-27T14:30:00.000Z')],
      new Map([['p1', 'Casa Relatório']]),
    );
    expect(csv.startsWith('\uFEFF')).toBe(true);
    const [header, row] = csv.replace('\uFEFF', '').trim().split('\r\n');
    expect(header).toBe('"Data";"Nome";"Telefone";"E-mail";"Imóvel";"Origem";"Status";"Mensagem"');
    expect(row).toContain('"27/12/2026, 11:30"');
    expect(row).toContain('"Maria Silva"');
    expect(row).toContain('"Casa Relatório"');
    expect(row).toContain('"Novo"');
  });

  it('escapa aspas, separador e texto que viraria fórmula na planilha', () => {
    const csv = leadsToCsv(
      [
        lead('l2', '2026-12-27T14:30:00.000Z', {
          name: '=SOMA(A1:A9)',
          message: 'Ele disse "quero"; ligue depois',
          status: 'contacted',
        }),
      ],
      new Map(),
    );
    expect(csv).toContain('"\'=SOMA(A1:A9)"');
    expect(csv).toContain('"Ele disse ""quero""; ligue depois"');
    expect(csv).toContain('"Contatado"');
  });
});

describe('endpoints do relatório', () => {
  let server: Server;
  let base: string;
  const store = new MemoryStore();

  beforeAll(async () => {
    server = createApp(store, 'test-secret').listen(0);
    const { port } = server.address() as AddressInfo;
    base = `http://127.0.0.1:${port}/api/v1`;
  });

  afterAll(() => server.close());

  async function register(email: string) {
    const res = await fetch(`${base}/auth/register`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        agencyName: 'Imobiliária Relatório',
        name: 'Corretora',
        email,
        password: 'segredo-forte',
      }),
    });
    expect(res.status).toBe(201);
    return (await res.json()) as { token: string; agency: { id: string } };
  }

  it('métricas por período, CSV filtrado e isolamento por imobiliária', async () => {
    const dono = await register('relatorio@imobiliaria.dev');
    const created = await fetch(`${base}/properties`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${dono.token}`,
      },
      body: JSON.stringify({
        tour: {
          id: 'tour-relatorio',
          name: 'Casa Relatório',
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
        },
      }),
    });
    const { property: createdProperty } = (await created.json()) as any;

    // Histórico plantado direto na loja: visita e lead antigos e recentes.
    const agencyId = dono.agency.id;
    const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();
    store.visitEvents.push(
      { ...view('v-antiga', daysAgo(60)), agencyId, propertyId: createdProperty.id },
      { ...view('v-recente', daysAgo(1)), agencyId, propertyId: createdProperty.id },
    );
    const leadAntigo = {
      ...lead('lead-antigo', daysAgo(60)),
      agencyId,
      propertyId: createdProperty.id,
      name: 'Lead Antigo',
    };
    const leadNovo = {
      ...lead('lead-novo', daysAgo(1)),
      agencyId,
      propertyId: createdProperty.id,
      name: 'Lead Novo',
    };
    store.leads.set(leadAntigo.id, leadAntigo);
    store.leads.set(leadNovo.id, leadNovo);

    const semana = await fetch(`${base}/metrics?period=7d`, {
      headers: { authorization: `Bearer ${dono.token}` },
    });
    const semanaBody = (await semana.json()) as any;
    expect(semana.status).toBe(200);
    expect(semanaBody.totals).toMatchObject({ visits: 1, leads: 1 });
    expect(semanaBody.daily).toHaveLength(7);

    const tudo = await fetch(`${base}/metrics`, {
      headers: { authorization: `Bearer ${dono.token}` },
    });
    expect(((await tudo.json()) as any).totals).toMatchObject({ visits: 2, leads: 2 });

    const invalido = await fetch(`${base}/metrics?period=1y`, {
      headers: { authorization: `Bearer ${dono.token}` },
    });
    expect(invalido.status).toBe(400);

    const csv = await fetch(`${base}/leads/export.csv?period=7d&status=new`, {
      headers: { authorization: `Bearer ${dono.token}` },
    });
    expect(csv.status).toBe(200);
    expect(csv.headers.get('content-type')).toContain('text/csv');
    expect(csv.headers.get('content-disposition')).toContain('vistora360-leads-');
    const csvText = await csv.text();
    expect(csvText).toContain('Lead Novo');
    expect(csvText).not.toContain('Lead Antigo');

    const outra = await register('outra-relatorio@imobiliaria.dev');
    const csvOutra = await fetch(`${base}/leads/export.csv`, {
      headers: { authorization: `Bearer ${outra.token}` },
    });
    expect(await csvOutra.text()).not.toContain('Lead Novo');
    expect((await fetch(`${base}/leads/export.csv`)).status).toBe(401);
    expect(
      (
        await fetch(`${base}/leads/export.csv?status=perdido`, {
          headers: { authorization: `Bearer ${dono.token}` },
        })
      ).status,
    ).toBe(400);
  });
});
