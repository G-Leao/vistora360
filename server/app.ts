import express, { type NextFunction, type Request, type Response } from 'express';
import cors from 'cors';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import type { Agency, Lead, PropertyRecord, Store } from './store.js';
import { summarizeMetrics } from './metrics.js';
import { inPeriod, leadsToCsv, parseMetricsPeriod, periodStart } from './report.js';
import { PLANS, planById, subscriptionAllowsPublishing, type PlanId } from './plans.js';
import { DemoBillingProvider, type BillingProvider } from './billing.js';
import { isMercadoPagoCheckoutUrl, rateLimit, securityHeaders } from './security.js';

// Imagem de tour: foto enviada (data URL raster), imagem HTTPS ou arquivo
// interno de demonstração. Nada de javascript:, data:text/html ou SVG
// enviado por usuário, que poderiam virar script na página pública.
const imageSchema = z
  .string()
  .max(8_000_000)
  .refine(
    (value) =>
      value === '' ||
      /^data:image\/(jpeg|png|webp|gif);base64,[a-zA-Z0-9+/=\s]+$/.test(value) ||
      /^https:\/\/[^\s"'<>]+$/.test(value) ||
      /^\/demo\/[a-z0-9-]+\.svg$/.test(value),
    'Imagem inválida.',
  );

const hotspotSchema = z.object({
  id: z.string().min(1).max(80),
  targetRoomId: z.string().min(1).max(80),
  yaw: z.number().min(-360).max(360),
  pitch: z.number().min(-90).max(90),
  label: z.string().max(120).optional(),
});

const roomSchema = z.object({
  id: z.string().min(1).max(80),
  name: z.string().trim().min(1).max(120),
  description: z.string().max(500).optional(),
  image: imageSchema,
  planX: z.number().min(0).max(100),
  planY: z.number().min(0).max(100),
  entryYaw: z.number().min(-360).max(360),
  planAngle: z.number().min(-360).max(360),
  hotspots: z.array(hotspotSchema).max(40),
});

const tourSchema = z.object({
  id: z.string().min(1).max(80),
  name: z.string().trim().min(1).max(160),
  description: z.string().max(500).optional(),
  planImage: imageSchema.optional(),
  rooms: z.array(roomSchema).max(60),
  createdAt: z.number().int().nonnegative().optional(),
  updatedAt: z.number().int().nonnegative().optional(),
});

const registerSchema = z.object({
  agencyName: z.string().trim().min(2).max(120),
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(160),
  password: z.string().min(10).max(72),
});

const loginSchema = z.object({
  email: z.string().trim().email().max(160),
  password: z.string().min(1).max(72),
});

const deleteAccountSchema = z.object({ password: z.string().min(1).max(72) });

const propertyInputSchema = z.object({
  tour: tourSchema,
  status: z.enum(['draft', 'published']).optional(),
});

const agencyPatchSchema = z.object({
  name: z.string().min(2).max(120).optional(),
  contactEmail: z.string().email().max(160).nullable().optional(),
  contactPhone: z
    .string()
    .max(32)
    .regex(/^[+()\d\s.-]*$/, 'Telefone inválido.')
    .nullable()
    .optional(),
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

async function uniqueSlug(store: Store, name: string, exceptId?: string) {
  const base = slugify(name);
  let slug = base;
  let n = 2;
  while (await store.slugTaken(slug, exceptId)) {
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
    publishedAt: p.publishedAt,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
  };
}

function publicAgency(a: Agency) {
  return {
    id: a.id,
    name: a.name,
    contactEmail: a.contactEmail,
    contactPhone: a.contactPhone,
    subscription: a.subscription,
  };
}

const checkoutSchema = z.object({
  planId: z.enum(['essencial', 'profissional', 'imobiliaria']),
});

// Fase 4: eventos de visita e leads do tour público.
const visitEventSchema = z.object({
  type: z.enum(['view', 'room', 'whatsapp_click', 'duration']),
  sessionId: z.string().min(8).max(80),
  roomId: z.string().min(1).max(80).nullable().optional(),
  source: z.string().max(80).optional(),
  durationSeconds: z.number().int().min(0).max(3600).nullable().optional(),
});

const leadSchema = z.object({
  name: z.string().trim().min(2).max(80),
  phone: z.string().trim().min(8).max(32),
  email: z.string().trim().email().max(160).nullable().optional(),
  message: z.string().trim().max(500).nullable().optional(),
  source: z.string().max(80).optional(),
  sessionId: z.string().min(8).max(80).optional(),
  consent: z.literal(true),
  // Campo isca anti-spam: pessoa não vê nem preenche.
  website: z.string().max(200).optional(),
});

const leadStatusSchema = z.object({
  status: z.enum(['new', 'contacted', 'archived']),
});

/** Origem limpa para métrica: só letras/números/ponto/hífen, curta. */
export function cleanSource(raw: string | undefined | null): string {
  const cleaned = (raw ?? '')
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .split('/')[0]
    .replace(/[^a-z0-9._-]/g, '')
    .slice(0, 60);
  return cleaned || 'direto';
}

/** Telefone brasileiro válido: 10–11 dígitos (com DDD) ou 12–13 com DDI 55. */
export function validPhone(raw: string): boolean {
  const digits = raw.replace(/\D/g, '');
  // Com DDI explícito, só aceito o Brasil (+55).
  if (raw.trim().startsWith('+') && !digits.startsWith('55')) return false;
  const national = digits.length > 11 && digits.startsWith('55') ? digits.slice(2) : digits;
  if (national.length !== 10 && national.length !== 11) return false;
  if (national[0] === '0') return false; // DDD não começa com zero
  // Celular (11 dígitos) tem o nono dígito 9 depois do DDD.
  if (national.length === 11 && national[2] !== '9') return false;
  return true;
}

function publicLead(lead: Lead, property?: PropertyRecord) {
  return {
    id: lead.id,
    propertyId: lead.propertyId,
    propertyName: property?.name ?? null,
    propertySlug: property?.slug ?? null,
    name: lead.name,
    phone: lead.phone,
    email: lead.email,
    message: lead.message,
    source: lead.source,
    status: lead.status,
    consentAt: lead.consentAt,
    consentVersion: lead.consentVersion,
    createdAt: lead.createdAt,
    updatedAt: lead.updatedAt,
  };
}

/** Problemas que impedem publicar; lista vazia = pode publicar. */
export function publishProblems(tour: unknown): string[] {
  const rooms = (tour as { rooms?: unknown })?.rooms;
  if (!Array.isArray(rooms) || rooms.length === 0) {
    return ['Adicione pelo menos um cômodo com foto 360° antes de publicar.'];
  }
  const semFoto = rooms.filter(
    (r) => typeof (r as { image?: unknown })?.image !== 'string' || !(r as { image: string }).image,
  );
  return semFoto.length
    ? [`${semFoto.length} cômodo(s) sem foto 360°. Complete as fotos antes de publicar.`]
    : [];
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export interface AppOptions {
  /** Origem do front (ex.: https://vistora360.vercel.app) para links públicos. */
  publicWebUrl?: string;
  /** Provedor de pagamento; sem chave real, modo demonstração honesto. */
  billing?: BillingProvider;
  /** Origens extras liberadas no CORS (além do front público e localhost). */
  corsOrigins?: string[];
  /** Confiar no proxy reverso para o IP real (atrás de Render/Vercel). */
  trustProxy?: boolean;
  /** Sobrescreve limites por rota (testes usam valores menores). */
  rateLimits?: Partial<Record<'auth' | 'register' | 'lead' | 'event' | 'webhook' | 'billing', number>>;
}

/** Versão do texto de autorização de contato aceito no formulário de lead. */
export const LEAD_CONSENT_VERSION = '2027-01-01';

export function createApp(store: Store, jwtSecret: string, options: AppOptions = {}) {
  const billing = options.billing ?? new DemoBillingProvider();
  const app = express();
  app.disable('x-powered-by');
  if (options.trustProxy) app.set('trust proxy', 1);
  app.use(securityHeaders);

  // CORS só para o front conhecido e desenvolvimento local. Requisição sem
  // Origin (curl, webhook, mesma origem) não precisa de CORS.
  const allowedOrigins = new Set<string>(options.corsOrigins ?? []);
  if (options.publicWebUrl) {
    try {
      allowedOrigins.add(new URL(options.publicWebUrl).origin);
    } catch {
      // URL pública inválida é tratada no checkout; aqui só não libera CORS.
    }
  }
  app.use(
    cors({
      origin(origin, callback) {
        if (
          !origin ||
          allowedOrigins.has(origin) ||
          /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)
        ) {
          callback(null, true);
        } else {
          callback(null, false);
        }
      },
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
      allowedHeaders: ['content-type', 'authorization'],
      maxAge: 600,
    }),
  );

  // Corpo grande só onde foto de tour viaja; o resto fica em 100 KB.
  const smallJson = express.json({ limit: '100kb' });
  const tourJson = express.json({ limit: '25mb' });
  app.use((req, res, next) => {
    const isTourWrite =
      (req.method === 'POST' && req.path === '/api/v1/properties') ||
      (req.method === 'PUT' && /^\/api\/v1\/properties\/[^/]+$/.test(req.path));
    return (isTourWrite ? tourJson : smallJson)(req, res, next);
  });

  // Log de acesso sem dado pessoal: método, caminho (sem query), status, tempo.
  app.use((req, res, next) => {
    const started = Date.now();
    res.on('finish', () => {
      console.log(
        JSON.stringify({
          tipo: 'acesso',
          metodo: req.method,
          caminho: req.path,
          status: res.statusCode,
          ms: Date.now() - started,
        }),
      );
    });
    next();
  });

  const limits = options.rateLimits ?? {};
  const authLimit = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: limits.auth ?? 30,
    key: (req) =>
      `${req.ip ?? ''}:${String((req.body as { email?: unknown })?.email ?? '').toLowerCase()}`,
  });
  const registerLimit = rateLimit({
    windowMs: 60 * 60 * 1000,
    max: limits.register ?? 30,
  });
  const leadLimit = rateLimit({
    windowMs: 60 * 60 * 1000,
    max: limits.lead ?? 30,
    key: (req) => `${req.ip ?? ''}:${String(req.params.slug ?? '')}`,
  });
  const eventLimit = rateLimit({
    windowMs: 60 * 60 * 1000,
    max: limits.event ?? 600,
    key: (req) => `${req.ip ?? ''}:${String(req.params.slug ?? '')}`,
  });
  const webhookLimit = rateLimit({ windowMs: 60 * 60 * 1000, max: limits.webhook ?? 300 });
  const billingLimit = rateLimit({
    windowMs: 60 * 60 * 1000,
    max: limits.billing ?? 60,
    key: (req) => `${req.ip ?? ''}:${(req as AuthedRequest).auth?.agencyId ?? ''}`,
  });

  const sign = (user: { id: string; agencyId: string }) =>
    jwt.sign({ sub: user.id, agencyId: user.agencyId } satisfies AuthPayload, jwtSecret, {
      algorithm: 'HS256',
      issuer: 'vistora360-api',
      audience: 'vistora360-painel',
      expiresIn: '7d',
    });

  // Hash descartável para o login gastar o mesmo tempo com e-mail
  // inexistente e com senha errada (não vaza quais e-mails têm conta).
  const dummyHash = bcrypt.hashSync('senha-descartavel-para-tempo-constante', 10);

  async function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
    const header = req.headers.authorization ?? '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : '';
    let payload: AuthPayload;
    try {
      payload = jwt.verify(token, jwtSecret, {
        algorithms: ['HS256'],
        issuer: 'vistora360-api',
        audience: 'vistora360-painel',
      }) as AuthPayload;
      if (typeof payload.sub !== 'string' || typeof payload.agencyId !== 'string') {
        throw new Error('payload inválido');
      }
    } catch {
      return res.status(401).json({ error: 'Sessão expirada. Entre novamente.' });
    }
    // Token de usuário excluído ou movido de imobiliária não vale mais:
    // a agência que manda é a do banco, não a que veio no token.
    const user = await store.findUserById(payload.sub).catch(() => null);
    if (!user || user.agencyId !== payload.agencyId) {
      return res.status(401).json({ error: 'Sessão expirada. Entre novamente.' });
    }
    req.auth = { sub: user.id, agencyId: user.agencyId };
    return next();
  }

  /** Limite do plano ao publicar; null = pode publicar. */
  async function publishLimitProblem(agencyId: string, exceptPropertyId?: string) {
    const agency = await store.findAgencyById(agencyId);
    if (!agency) return { status: 404, body: { error: 'Imobiliária não encontrada.' } };
    const plan = planById(agency.subscription.planId);
    if (!subscriptionAllowsPublishing(agency.subscription)) {
      return {
        status: 403,
        body: {
          error:
            agency.subscription.status === 'trial'
              ? 'Seu período de teste terminou. Escolha um plano para voltar a publicar tours.'
              : 'Sua assinatura não está ativa. Regularize o plano para voltar a publicar tours.',
          code: 'SUBSCRIPTION_INACTIVE',
          planId: plan.id,
        },
      };
    }
    if (plan.publishedLimit !== null) {
      const published = (await store.listProperties(agencyId)).filter(
        (p) => p.status === 'published' && p.id !== exceptPropertyId,
      ).length;
      if (published >= plan.publishedLimit) {
        return {
          status: 403,
          body: {
            error: `Limite do plano ${plan.name} atingido: ${plan.publishedLimit} imóveis publicados. Despublique um imóvel ou faça upgrade de plano para publicar outro.`,
            code: 'PLAN_LIMIT_REACHED',
            planId: plan.id,
            usage: { published, limit: plan.publishedLimit },
          },
        };
      }
    }
    return null;
  }

  app.get('/api/v1/health', async (_req, res) => {
    const database = await store.ping().catch(() => false);
    if (!database) {
      return res.status(503).json({ status: 'degraded', service: 'vistora360-api', database: false });
    }
    return res.json({ status: 'ok', service: 'vistora360-api', database: true });
  });

  app.post('/api/v1/auth/register', registerLimit, async (req, res) => {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Confira os dados do cadastro.' });
    }
    const { agencyName, name, password } = parsed.data;
    const email = parsed.data.email.toLowerCase();
    if (await store.findUserByEmail(email)) {
      return res.status(409).json({ error: 'Este e-mail já tem conta. Faça login.' });
    }
    const agency = await store.createAgency(agencyName, email);
    let user;
    try {
      user = await store.createUser({
        agencyId: agency.id,
        name,
        email,
        passwordHash: await bcrypt.hash(password, 10),
      });
    } catch {
      // Corrida de cadastro com o mesmo e-mail: desfaz a imobiliária órfã.
      await store.deleteAgency(agency.id).catch(() => undefined);
      return res.status(409).json({ error: 'Este e-mail já tem conta. Faça login.' });
    }
    return res.status(201).json({
      token: sign(user),
      user: { id: user.id, name: user.name, email: user.email },
      agency: publicAgency(agency),
    });
  });

  app.post('/api/v1/auth/login', authLimit, async (req, res) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Confira e-mail e senha.' });
    }
    const user = await store.findUserByEmail(parsed.data.email.toLowerCase());
    const passwordOk = await bcrypt.compare(
      parsed.data.password,
      user?.passwordHash ?? dummyHash,
    );
    if (!user || !passwordOk) {
      return res.status(401).json({ error: 'E-mail ou senha incorretos.' });
    }
    const agency = await store.findAgencyById(user.agencyId);
    return res.json({
      token: sign(user),
      user: { id: user.id, name: user.name, email: user.email },
      agency: agency ? publicAgency(agency) : null,
    });
  });

  app.get('/api/v1/auth/me', requireAuth, async (req: AuthedRequest, res) => {
    const user = await store.findUserById(req.auth!.sub);
    if (!user) return res.status(401).json({ error: 'Sessão expirada. Entre novamente.' });
    const agency = await store.findAgencyById(user.agencyId);
    return res.json({
      user: { id: user.id, name: user.name, email: user.email },
      agency: agency ? publicAgency(agency) : null,
    });
  });

  // Portabilidade: tudo que a conta guarda, em JSON, só da própria conta.
  app.get('/api/v1/auth/export', requireAuth, async (req: AuthedRequest, res) => {
    const agencyId = req.auth!.agencyId;
    const [user, agency, properties, leads] = await Promise.all([
      store.findUserById(req.auth!.sub),
      store.findAgencyById(agencyId),
      store.listProperties(agencyId),
      store.listLeads(agencyId),
    ]);
    if (!user || !agency) return res.status(404).json({ error: 'Conta não encontrada.' });
    res.set(
      'Content-Disposition',
      `attachment; filename="vistora360-meus-dados-${new Date().toISOString().slice(0, 10)}.json"`,
    );
    return res.json({
      exportedAt: new Date().toISOString(),
      user: { id: user.id, name: user.name, email: user.email, createdAt: user.createdAt },
      agency: { ...publicAgency(agency), createdAt: agency.createdAt },
      properties: properties.map(publicProperty),
      leads: leads.map((lead) =>
        publicLead(lead, properties.find((property) => property.id === lead.propertyId)),
      ),
    });
  });

  // Exclusão da conta: exige a senha e apaga imobiliária, usuários, imóveis,
  // leads e métricas. Assinatura paga ativa precisa ser cancelada antes,
  // para a exclusão não esconder uma cobrança recorrente viva.
  app.delete('/api/v1/auth/account', requireAuth, authLimit, async (req: AuthedRequest, res) => {
    const parsed = deleteAccountSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Informe a senha para excluir a conta.' });
    const [user, agency] = await Promise.all([
      store.findUserById(req.auth!.sub),
      store.findAgencyById(req.auth!.agencyId),
    ]);
    if (!user || !agency) return res.status(404).json({ error: 'Conta não encontrada.' });
    if (!(await bcrypt.compare(parsed.data.password, user.passwordHash))) {
      return res.status(401).json({ error: 'Senha incorreta. A conta não foi excluída.' });
    }
    if (
      agency.subscription.providerSubscriptionId &&
      agency.subscription.status === 'active' &&
      !agency.subscription.cancelAtPeriodEnd
    ) {
      return res.status(409).json({
        error: 'Cancele a assinatura antes de excluir a conta, para não continuar sendo cobrado.',
        code: 'SUBSCRIPTION_ACTIVE',
      });
    }
    await store.deleteAgency(agency.id);
    return res.status(204).send();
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
    if (parsed.data.status === 'published') {
      const problems = publishProblems(tour);
      if (problems.length) return res.status(422).json({ error: problems[0] });
      const limit = await publishLimitProblem(req.auth!.agencyId);
      if (limit) return res.status(limit.status).json(limit.body);
    }
    const property = await store.createProperty({
      agencyId: req.auth!.agencyId,
      name: tour.name,
      description: tour.description ?? null,
      status: parsed.data.status ?? 'draft',
      slug: await uniqueSlug(store, tour.name),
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
    const nextStatus = parsed.data.status ?? current.status;
    if (nextStatus === 'published') {
      const problems = publishProblems(tour);
      if (problems.length) return res.status(422).json({ error: problems[0] });
      if (current.status !== 'published') {
        const limit = await publishLimitProblem(req.auth!.agencyId, current.id);
        if (limit) return res.status(limit.status).json(limit.body);
      }
    }
    const updated = await store.updateProperty(req.auth!.agencyId, String(req.params.id), {
      name: tour.name,
      description: tour.description ?? null,
      status: nextStatus,
      // Slug publicado não muda ao renomear: o link já está no anúncio.
      slug:
        current.status === 'published' || tour.name === current.name
          ? current.slug
          : await uniqueSlug(store, tour.name, current.id),
      publishedAt:
        nextStatus === 'published'
          ? (current.publishedAt ?? new Date().toISOString())
          : null,
      tour,
    });
    return res.json({ property: publicProperty(updated!) });
  });

  app.delete('/api/v1/properties/:id', requireAuth, async (req: AuthedRequest, res) => {
    const deleted = await store.deleteProperty(req.auth!.agencyId, String(req.params.id));
    if (!deleted) return res.status(404).json({ error: 'Imóvel não encontrado.' });
    return res.status(204).send();
  });

  app.patch('/api/v1/agency', requireAuth, async (req: AuthedRequest, res) => {
    const parsed = agencyPatchSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Confira os dados de contato da imobiliária.' });
    }
    const patch = { ...parsed.data };
    if (patch.contactEmail) patch.contactEmail = patch.contactEmail.toLowerCase();
    if (patch.contactPhone !== undefined) {
      patch.contactPhone = patch.contactPhone?.trim() || null;
    }
    const agency = await store.updateAgency(req.auth!.agencyId, patch);
    if (!agency) return res.status(404).json({ error: 'Imobiliária não encontrada.' });
    return res.json({ agency: publicAgency(agency) });
  });

  async function setPublished(req: AuthedRequest, res: Response, publish: boolean) {
    const current = await store.getProperty(req.auth!.agencyId, String(req.params.id));
    if (!current) return res.status(404).json({ error: 'Imóvel não encontrado.' });
    if (publish) {
      const problems = publishProblems(current.tour);
      if (problems.length) return res.status(422).json({ error: problems[0] });
      if (current.status !== 'published') {
        const limit = await publishLimitProblem(req.auth!.agencyId, current.id);
        if (limit) return res.status(limit.status).json(limit.body);
      }
    }
    const updated = await store.updateProperty(req.auth!.agencyId, current.id, {
      status: publish ? 'published' : 'draft',
      publishedAt: publish ? (current.publishedAt ?? new Date().toISOString()) : null,
    });
    return res.json({ property: publicProperty(updated!) });
  }

  app.post('/api/v1/properties/:id/publish', requireAuth, (req: AuthedRequest, res) =>
    setPublished(req, res, true),
  );
  app.post('/api/v1/properties/:id/unpublish', requireAuth, (req: AuthedRequest, res) =>
    setPublished(req, res, false),
  );

  // ---- Fase 3: planos e assinatura ----
  app.get('/api/v1/plans', (_req, res) => {
    res.json({ plans: PLANS });
  });

  app.get('/api/v1/billing', requireAuth, async (req: AuthedRequest, res) => {
    const agency = await store.findAgencyById(req.auth!.agencyId);
    if (!agency) return res.status(404).json({ error: 'Imobiliária não encontrada.' });
    const plan = planById(agency.subscription.planId);
    const published = (await store.listProperties(agency.id)).filter(
      (p) => p.status === 'published',
    ).length;
    return res.json({
      plans: PLANS,
      plan,
      subscription: agency.subscription,
      usage: { published, limit: plan.publishedLimit },
      checkout: {
        provider: billing.name,
        configured: billing.configured,
        mode: billing.configured ? 'real' : 'demo',
      },
    });
  });

  app.post('/api/v1/billing/checkout', requireAuth, billingLimit, async (req: AuthedRequest, res) => {
    const parsed = checkoutSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Plano inválido.' });
    const agency = await store.findAgencyById(req.auth!.agencyId);
    const user = await store.findUserById(req.auth!.sub);
    if (!agency || !user) return res.status(404).json({ error: 'Conta não encontrada.' });
    const plan = planById(parsed.data.planId as PlanId);
    // Preço, moeda e limite vêm sempre do catálogo do servidor; qualquer
    // valor enviado pelo navegador é ignorado pelo schema.
    if (billing.configured) {
      let publicUrl: URL | null = null;
      try {
        publicUrl = new URL(options.publicWebUrl ?? '');
      } catch {
        publicUrl = null;
      }
      if (!publicUrl || publicUrl.protocol !== 'https:') {
        return res.status(503).json({
          error: 'Checkout indisponível: a URL pública HTTPS do site não está configurada.',
        });
      }
    }
    try {
      const result = await billing.createCheckout({
        agencyId: agency.id,
        agencyName: agency.name,
        payerEmail: user.email,
        plan,
        backUrl: `${(options.publicWebUrl ?? '').replace(/\/$/, '')}/?assinatura=retorno`,
      });
      if (result.checkoutUrl && !isMercadoPagoCheckoutUrl(result.checkoutUrl)) {
        return res.status(502).json({ error: 'O provedor devolveu um link de checkout inválido.' });
      }
      // Modo demonstração não muda o plano: nada de cobrança ou upgrade fake.
      return res.json(result);
    } catch (e) {
      return res
        .status(502)
        .json({ error: e instanceof Error ? e.message : 'Não foi possível abrir o checkout.' });
    }
  });

  app.post('/api/v1/billing/cancel', requireAuth, billingLimit, async (req: AuthedRequest, res) => {
    const agency = await store.findAgencyById(req.auth!.agencyId);
    if (!agency) return res.status(404).json({ error: 'Imobiliária não encontrada.' });
    // Com assinatura real, cancela primeiro no provedor: só marcar local
    // manteria a cobrança recorrente viva no cartão.
    if (billing.configured && agency.subscription.providerSubscriptionId) {
      try {
        await billing.cancelSubscription(agency.subscription.providerSubscriptionId);
      } catch (e) {
        return res.status(502).json({
          error:
            e instanceof Error
              ? e.message
              : 'O provedor não confirmou o cancelamento. Nada foi alterado.',
        });
      }
    }
    const updated = await store.updateSubscription(agency.id, {
      ...agency.subscription,
      cancelAtPeriodEnd: true,
    });
    return res.json({
      subscription: updated!.subscription,
      message: agency.subscription.currentPeriodEnd
        ? 'Cancelamento agendado: o plano vale até o fim do período atual e não renova.'
        : 'Cancelamento agendado: o plano não será renovado.',
    });
  });

  // Webhook do Mercado Pago: confirma a assinatura direto no provedor
  // antes de ativar qualquer plano (o corpo do webhook não é confiável).
  app.post('/api/v1/billing/webhook/mercado-pago', webhookLimit, async (req, res) => {
    const id = String(req.body?.data?.id ?? req.body?.id ?? '').slice(0, 120);
    if (!billing.configured || !id) {
      return res.json({ received: true, applied: false, mode: billing.configured ? 'real' : 'demo' });
    }
    const remote = await billing.fetchSubscription(id).catch(() => null);
    const [agencyId, planId] = (remote?.externalReference ?? '').split(':');
    if (!remote || !agencyId || !PLANS.some((p) => p.id === planId)) {
      return res.json({ received: true, applied: false });
    }
    const agency = await store.findAgencyById(agencyId);
    if (!agency) return res.json({ received: true, applied: false });
    // Valor e moeda conferidos contra o catálogo: assinatura adulterada ou
    // de outro produto não ativa plano.
    const plan = planById(planId);
    if (
      (remote.transactionAmount != null &&
        Math.round(remote.transactionAmount * 100) !== plan.priceCents) ||
      (remote.currencyId != null && remote.currencyId !== 'BRL')
    ) {
      return res.json({ received: true, applied: false });
    }
    // Fim do período vem do provedor. Sem essa data, replay do mesmo webhook
    // não estende o período de uma assinatura já ativa.
    const sameSubscription =
      agency.subscription.providerSubscriptionId === id &&
      agency.subscription.status === 'active';
    const periodEnd =
      remote.nextPaymentDate ??
      (sameSubscription && agency.subscription.currentPeriodEnd
        ? agency.subscription.currentPeriodEnd
        : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString());
    if (remote.status === 'authorized') {
      await store.updateSubscription(agencyId, {
        planId: planId as PlanId,
        status: 'active',
        currentPeriodEnd: periodEnd,
        cancelAtPeriodEnd: false,
        provider: 'mercado_pago',
        providerSubscriptionId: id,
      });
      return res.json({ received: true, applied: true });
    }
    if (remote.status === 'cancelled' || remote.status === 'paused') {
      await store.updateSubscription(agencyId, {
        ...agency.subscription,
        status: remote.status === 'paused' ? 'past_due' : 'canceled',
        provider: 'mercado_pago',
        providerSubscriptionId: id,
      });
      return res.json({ received: true, applied: true });
    }
    return res.json({ received: true, applied: false });
  });

  // Página pública do tour: sem login, só imóvel publicado.
  // Rascunho responde 404 igual a slug inexistente (não vaza existência).
  app.get('/api/v1/public/tours/:slug', async (req, res) => {
    const property = await store.getPublishedBySlug(String(req.params.slug));
    if (!property) {
      return res.status(404).json({ error: 'Tour não encontrado ou não publicado.' });
    }
    const agency = await store.findAgencyById(property.agencyId);
    const { id: _id, status: _status, ...rest } = publicProperty(property);
    return res.json({
      property: rest,
      agency: agency
        ? { name: agency.name, contactEmail: agency.contactEmail, contactPhone: agency.contactPhone }
        : null,
    });
  });

  // ---- Fase 4: métricas e leads ----

  // Registra visita/clique no tour público. Sem login e sem dado pessoal:
  // só sessão anônima, cômodo, origem e tempo de permanência.
  app.post('/api/v1/public/tours/:slug/events', eventLimit, async (req, res) => {
    const property = await store.getPublishedBySlug(String(req.params.slug));
    if (!property) {
      return res.status(404).json({ error: 'Tour não encontrado ou não publicado.' });
    }
    const parsed = visitEventSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Evento inválido.' });
    const { type, sessionId } = parsed.data;

    let roomId: string | null = null;
    let roomName: string | null = null;
    if (type === 'room') {
      const rooms = (property.tour as { rooms?: { id: string; name: string }[] }).rooms ?? [];
      const room = rooms.find((r) => r.id === parsed.data.roomId);
      if (!room) return res.status(400).json({ error: 'Cômodo não encontrado neste tour.' });
      roomId = room.id;
      roomName = room.name;
    }

    // Recarregar a página não infla a métrica: mesma sessão, mesmo imóvel,
    // uma visita a cada 30 minutos.
    if (type === 'view') {
      const since = Date.now() - 30 * 60 * 1000;
      const recent = (await store.listVisitEvents(property.agencyId)).some(
        (e) =>
          e.propertyId === property.id &&
          e.type === 'view' &&
          e.sessionId === sessionId &&
          new Date(e.createdAt).getTime() >= since,
      );
      if (recent) return res.json({ recorded: false, deduplicated: true });
    }

    await store.createVisitEvent({
      agencyId: property.agencyId,
      propertyId: property.id,
      type,
      sessionId,
      roomId,
      roomName,
      source: cleanSource(parsed.data.source),
      durationSeconds: type === 'duration' ? (parsed.data.durationSeconds ?? null) : null,
    });
    return res.status(201).json({ recorded: true });
  });

  // Formulário de interesse do tour público: cai na caixa de leads do painel.
  app.post('/api/v1/public/tours/:slug/leads', leadLimit, async (req, res) => {
    const property = await store.getPublishedBySlug(String(req.params.slug));
    if (!property) {
      return res.status(404).json({ error: 'Tour não encontrado ou não publicado.' });
    }
    const parsed = leadSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: 'Confira nome, telefone (com DDD) e a autorização de contato.',
      });
    }
    // Isca anti-spam preenchida: responde como se tivesse dado certo,
    // mas não guarda nada.
    if (parsed.data.website?.trim()) {
      return res.status(201).json({ received: true });
    }
    if (!validPhone(parsed.data.phone)) {
      return res.status(400).json({ error: 'Telefone inválido. Informe o número com DDD.' });
    }
    // Mesmo telefone no mesmo imóvel em 24h não duplica o lead.
    const digits = parsed.data.phone.replace(/\D/g, '');
    const since = Date.now() - 24 * 60 * 60 * 1000;
    const duplicate = (await store.listLeads(property.agencyId)).some(
      (l) =>
        l.propertyId === property.id &&
        l.phone.replace(/\D/g, '') === digits &&
        new Date(l.createdAt).getTime() >= since,
    );
    if (duplicate) return res.json({ received: true, deduplicated: true });

    const lead = await store.createLead({
      agencyId: property.agencyId,
      propertyId: property.id,
      name: parsed.data.name,
      phone: parsed.data.phone,
      email: parsed.data.email?.toLowerCase() || null,
      message: parsed.data.message?.trim() || null,
      source: cleanSource(parsed.data.source),
      consentAt: new Date().toISOString(),
      consentVersion: LEAD_CONSENT_VERSION,
    });
    return res.status(201).json({
      received: true,
      message: 'Interesse registrado. A imobiliária entra em contato em breve.',
      leadId: lead.id,
    });
  });

  // Relatório por período: ?period=7d|30d|90d|all (sem parâmetro, tudo).
  app.get('/api/v1/metrics', requireAuth, async (req: AuthedRequest, res) => {
    const period = parseMetricsPeriod(req.query.period);
    if (!period) return res.status(400).json({ error: 'Período inválido. Use 7d, 30d, 90d ou all.' });
    const agencyId = req.auth!.agencyId;
    const [properties, events, leads] = await Promise.all([
      store.listProperties(agencyId),
      store.listVisitEvents(agencyId),
      store.listLeads(agencyId),
    ]);
    return res.json(summarizeMetrics(properties, events, leads, { period }));
  });

  app.get('/api/v1/properties/:id/metrics', requireAuth, async (req: AuthedRequest, res) => {
    const period = parseMetricsPeriod(req.query.period);
    if (!period) return res.status(400).json({ error: 'Período inválido. Use 7d, 30d, 90d ou all.' });
    const agencyId = req.auth!.agencyId;
    const property = await store.getProperty(agencyId, String(req.params.id));
    if (!property) return res.status(404).json({ error: 'Imóvel não encontrado.' });
    const [events, leads] = await Promise.all([
      store.listVisitEvents(agencyId),
      store.listLeads(agencyId),
    ]);
    const summary = summarizeMetrics([property], events, leads, { period });
    return res.json({ period, since: summary.since, daily: summary.daily, metrics: summary.properties[0] });
  });

  // Exportação da caixa de leads para planilha, com os mesmos filtros do
  // painel: ?status=new|contacted|archived e ?period=7d|30d|90d|all.
  app.get('/api/v1/leads/export.csv', requireAuth, async (req: AuthedRequest, res) => {
    const period = parseMetricsPeriod(req.query.period);
    if (!period) return res.status(400).json({ error: 'Período inválido. Use 7d, 30d, 90d ou all.' });
    const status = req.query.status;
    if (status !== undefined && !['new', 'contacted', 'archived'].includes(String(status))) {
      return res.status(400).json({ error: 'Status inválido.' });
    }
    const agencyId = req.auth!.agencyId;
    const [leads, properties] = await Promise.all([
      store.listLeads(agencyId),
      store.listProperties(agencyId),
    ]);
    const start = periodStart(period, new Date());
    const selected = leads.filter(
      (lead) =>
        (status === undefined || lead.status === status) && inPeriod(lead.createdAt, start),
    );
    const nameById = new Map(properties.map((property) => [property.id, property.name]));
    const stamp = new Date().toISOString().slice(0, 10);
    res
      .type('text/csv; charset=utf-8')
      .set('Content-Disposition', `attachment; filename="vistora360-leads-${stamp}.csv"`)
      .send(leadsToCsv(selected, nameById));
  });

  app.get('/api/v1/leads', requireAuth, async (req: AuthedRequest, res) => {
    const agencyId = req.auth!.agencyId;
    const [leads, properties] = await Promise.all([
      store.listLeads(agencyId),
      store.listProperties(agencyId),
    ]);
    const byId = new Map(properties.map((p) => [p.id, p]));
    return res.json({ leads: leads.map((l) => publicLead(l, byId.get(l.propertyId))) });
  });

  app.patch('/api/v1/leads/:id', requireAuth, async (req: AuthedRequest, res) => {
    const parsed = leadStatusSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Status inválido.' });
    const agencyId = req.auth!.agencyId;
    const updated = await store.updateLeadStatus(
      agencyId,
      String(req.params.id),
      parsed.data.status,
    );
    if (!updated) return res.status(404).json({ error: 'Lead não encontrado.' });
    const property = await store.getProperty(agencyId, updated.propertyId);
    return res.json({ lead: publicLead(updated, property ?? undefined) });
  });

  app.delete('/api/v1/leads/:id', requireAuth, async (req: AuthedRequest, res) => {
    const deleted = await store.deleteLead(req.auth!.agencyId, String(req.params.id));
    if (!deleted) return res.status(404).json({ error: 'Lead não encontrado.' });
    return res.status(204).send();
  });

  // Link de compartilhamento com metadados sociais (Open Graph) para
  // WhatsApp/redes: robôs leem as tags; pessoas são redirecionadas ao tour.
  app.get('/share/:slug', async (req, res) => {
    const slug = String(req.params.slug);
    const property = await store.getPublishedBySlug(slug);
    if (!property) return res.status(404).send('Tour não encontrado ou não publicado.');
    const agency = await store.findAgencyById(property.agencyId);
    const tour = property.tour as { rooms?: { image?: string }[] };
    const cover = tour.rooms?.find((r) => r.image?.startsWith('https://'))?.image;
    const webBase = (options.publicWebUrl ?? '').replace(/\/$/, '');
    const tourUrl = `${webBase}/tour/${encodeURIComponent(slug)}`;
    const title = `${property.name} — visita virtual 360°`;
    const description =
      property.description ??
      `Ande pelo imóvel em 360°${agency ? ` · ${agency.name}` : ''} · Vistora360`;
    res.type('html').send(`<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8">
<title>${escapeHtml(title)}</title>
<meta name="description" content="${escapeHtml(description)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Vistora360">
<meta property="og:title" content="${escapeHtml(title)}">
<meta property="og:description" content="${escapeHtml(description)}">
<meta property="og:url" content="${escapeHtml(tourUrl)}">
${cover ? `<meta property="og:image" content="${escapeHtml(cover)}">` : ''}
<meta name="twitter:card" content="${cover ? 'summary_large_image' : 'summary'}">
<meta http-equiv="refresh" content="0;url=${escapeHtml(tourUrl)}">
</head><body><p>Abrindo a visita virtual… <a href="${escapeHtml(tourUrl)}">${escapeHtml(property.name)}</a></p>
</body></html>`);
  });

  app.use((_req, res) => res.status(404).json({ error: 'Rota não encontrada.' }));

  // Erro nunca vaza pilha nem detalhe interno para o navegador.
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const status =
      typeof err === 'object' && err !== null && 'status' in err
        ? Number((err as { status: unknown }).status)
        : 500;
    if (status === 413) {
      return res.status(413).json({ error: 'Arquivo ou dados grandes demais.' });
    }
    if (status === 400) {
      return res.status(400).json({ error: 'Dados inválidos.' });
    }
    console.error(
      JSON.stringify({ tipo: 'erro', erro: err instanceof Error ? err.name : 'desconhecido' }),
    );
    return res.status(500).json({ error: 'Erro interno. Tente novamente em instantes.' });
  });

  return app;
}
