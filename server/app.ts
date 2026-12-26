import express, { type NextFunction, type Request, type Response } from 'express';
import cors from 'cors';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import type { PropertyRecord, Store } from './store.js';

const tourSchema = z
  .object({
    id: z.string().min(1),
    name: z.string().min(1).max(160),
    description: z.string().max(500).optional(),
    rooms: z.array(z.object({ id: z.string(), name: z.string() }).passthrough()).max(60),
  })
  .passthrough();

const registerSchema = z.object({
  agencyName: z.string().min(2).max(120),
  name: z.string().min(2).max(120),
  email: z.string().email().max(160),
  password: z.string().min(8).max(72),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

const propertyInputSchema = z.object({
  tour: tourSchema,
  status: z.enum(['draft', 'published']).optional(),
});

interface AuthPayload {
  sub: string;
  agencyId: string;
}

type AuthedRequest = Request & { auth?: AuthPayload };

export function slugify(text: string): string {
  const slug = text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return slug || 'imovel';
}

async function uniqueSlug(store: Store, agencyId: string, name: string, exceptId?: string) {
  const base = slugify(name);
  let slug = base;
  let n = 2;
  while (await store.slugTaken(agencyId, slug, exceptId)) {
    slug = `${base}-${n++}`;
  }
  return slug;
}

function publicProperty(p: PropertyRecord) {
  const tour = p.tour as { rooms?: unknown[] };
  return {
    id: p.id,
    name: p.name,
    description: p.description,
    status: p.status,
    slug: p.slug,
    roomsCount: Array.isArray(tour?.rooms) ? tour.rooms.length : 0,
    tour: p.tour,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
  };
}

export function createApp(store: Store, jwtSecret: string) {
  const app = express();
  app.use(cors());
  app.use(express.json({ limit: '25mb' }));

  const sign = (user: { id: string; agencyId: string }) =>
    jwt.sign({ sub: user.id, agencyId: user.agencyId } satisfies AuthPayload, jwtSecret, {
      expiresIn: '7d',
    });

  function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
    const header = req.headers.authorization ?? '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : '';
    try {
      req.auth = jwt.verify(token, jwtSecret) as AuthPayload;
      next();
    } catch {
      res.status(401).json({ error: 'Sessão expirada. Entre novamente.' });
    }
  }

  app.get('/api/v1/health', (_req, res) => {
    res.json({ status: 'ok', service: 'vistora360-api' });
  });

  app.post('/api/v1/auth/register', async (req, res) => {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Confira os dados do cadastro.' });
    }
    const { agencyName, name, password } = parsed.data;
    const email = parsed.data.email.toLowerCase();
    if (await store.findUserByEmail(email)) {
      return res.status(409).json({ error: 'Este e-mail já tem conta. Faça login.' });
    }
    const agency = await store.createAgency(agencyName);
    const user = await store.createUser({
      agencyId: agency.id,
      name,
      email,
      passwordHash: await bcrypt.hash(password, 10),
    });
    return res.status(201).json({
      token: sign(user),
      user: { id: user.id, name: user.name, email: user.email },
      agency: { id: agency.id, name: agency.name },
    });
  });

  app.post('/api/v1/auth/login', async (req, res) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Confira e-mail e senha.' });
    }
    const user = await store.findUserByEmail(parsed.data.email.toLowerCase());
    if (!user || !(await bcrypt.compare(parsed.data.password, user.passwordHash))) {
      return res.status(401).json({ error: 'E-mail ou senha incorretos.' });
    }
    const agency = await store.findAgencyById(user.agencyId);
    return res.json({
      token: sign(user),
      user: { id: user.id, name: user.name, email: user.email },
      agency: agency ? { id: agency.id, name: agency.name } : null,
    });
  });

  app.get('/api/v1/auth/me', requireAuth, async (req: AuthedRequest, res) => {
    const user = await store.findUserById(req.auth!.sub);
    if (!user) return res.status(401).json({ error: 'Sessão expirada. Entre novamente.' });
    const agency = await store.findAgencyById(user.agencyId);
    return res.json({
      user: { id: user.id, name: user.name, email: user.email },
      agency: agency ? { id: agency.id, name: agency.name } : null,
    });
  });

  app.get('/api/v1/properties', requireAuth, async (req: AuthedRequest, res) => {
    const properties = await store.listProperties(req.auth!.agencyId);
    res.json({ properties: properties.map(publicProperty) });
  });

  app.post('/api/v1/properties', requireAuth, async (req: AuthedRequest, res) => {
    const parsed = propertyInputSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Tour inválido.' });
    }
    const { tour } = parsed.data;
    const property = await store.createProperty({
      agencyId: req.auth!.agencyId,
      name: tour.name,
      description: tour.description ?? null,
      status: parsed.data.status ?? 'draft',
      slug: await uniqueSlug(store, req.auth!.agencyId, tour.name),
      tour,
    });
    return res.status(201).json({ property: publicProperty(property) });
  });

  app.get('/api/v1/properties/:id', requireAuth, async (req: AuthedRequest, res) => {
    const property = await store.getProperty(req.auth!.agencyId, String(req.params.id));
    if (!property) return res.status(404).json({ error: 'Imóvel não encontrado.' });
    return res.json({ property: publicProperty(property) });
  });

  app.put('/api/v1/properties/:id', requireAuth, async (req: AuthedRequest, res) => {
    const parsed = propertyInputSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Tour inválido.' });
    }
    const current = await store.getProperty(req.auth!.agencyId, String(req.params.id));
    if (!current) return res.status(404).json({ error: 'Imóvel não encontrado.' });
    const { tour } = parsed.data;
    const updated = await store.updateProperty(req.auth!.agencyId, String(req.params.id), {
      name: tour.name,
      description: tour.description ?? null,
      status: parsed.data.status ?? current.status,
      slug:
        tour.name === current.name
          ? current.slug
          : await uniqueSlug(store, req.auth!.agencyId, tour.name, current.id),
      tour,
    });
    return res.json({ property: publicProperty(updated!) });
  });

  app.delete('/api/v1/properties/:id', requireAuth, async (req: AuthedRequest, res) => {
    const deleted = await store.deleteProperty(req.auth!.agencyId, String(req.params.id));
    if (!deleted) return res.status(404).json({ error: 'Imóvel não encontrado.' });
    return res.status(204).send();
  });

  app.use((_req, res) => res.status(404).json({ error: 'Rota não encontrada.' }));

  return app;
}
