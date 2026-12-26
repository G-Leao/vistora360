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
  rooms: [{ id: 'sala', name: 'Sala', image: '', planX: 50, planY: 50, entryYaw: 0, planAngle: 0, hotspots: [] }],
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

describe('API Vistora360 — Fase 1', () => {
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
});
