import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { trialSubscription, type Subscription } from './plans.js';

export interface Agency {
  id: string;
  name: string;
  /** E-mail exibido na página pública do tour. */
  contactEmail: string | null;
  /** Telefone/WhatsApp exibido na página pública (só dígitos ou formatado). */
  contactPhone: string | null;
  subscription: Subscription;
  createdAt: string;
}

export interface User {
  id: string;
  agencyId: string;
  name: string;
  email: string;
  passwordHash: string;
  createdAt: string;
}

export type PropertyStatus = 'draft' | 'published';

export interface PropertyRecord {
  id: string;
  agencyId: string;
  name: string;
  description: string | null;
  status: PropertyStatus;
  slug: string;
  tour: unknown;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export type VisitEventType = 'view' | 'room' | 'whatsapp_click' | 'duration';

/** Evento anônimo de visita ao tour público (sem IP nem dado pessoal). */
export interface VisitEvent {
  id: string;
  agencyId: string;
  propertyId: string;
  type: VisitEventType;
  /** Id aleatório gerado no navegador do visitante, por aba/sessão. */
  sessionId: string;
  roomId: string | null;
  roomName: string | null;
  /** Origem do clique: utm_source, domínio de referência ou 'direto'. */
  source: string;
  durationSeconds: number | null;
  createdAt: string;
}

export type LeadStatus = 'new' | 'contacted' | 'archived';

/** Interesse enviado pelo formulário do tour público. */
export interface Lead {
  id: string;
  agencyId: string;
  propertyId: string;
  name: string;
  phone: string;
  email: string | null;
  message: string | null;
  source: string;
  status: LeadStatus;
  /** Quando a pessoa autorizou o contato e qual texto ela aceitou. */
  consentAt: string | null;
  consentVersion: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Store {
  createAgency(name: string, contactEmail?: string | null): Promise<Agency>;
  updateAgency(
    id: string,
    patch: Partial<Pick<Agency, 'name' | 'contactEmail' | 'contactPhone'>>,
  ): Promise<Agency | null>;
  updateSubscription(id: string, subscription: Subscription): Promise<Agency | null>;
  createUser(input: Omit<User, 'id' | 'createdAt'>): Promise<User>;
  findUserByEmail(email: string): Promise<User | null>;
  findUserById(id: string): Promise<User | null>;
  findAgencyById(id: string): Promise<Agency | null>;
  listProperties(agencyId: string): Promise<PropertyRecord[]>;
  getProperty(agencyId: string, id: string): Promise<PropertyRecord | null>;
  createProperty(
    input: Omit<PropertyRecord, 'id' | 'createdAt' | 'updatedAt' | 'publishedAt'> & {
      publishedAt?: string | null;
    },
  ): Promise<PropertyRecord>;
  updateProperty(
    agencyId: string,
    id: string,
    patch: Partial<
      Pick<PropertyRecord, 'name' | 'description' | 'status' | 'slug' | 'tour' | 'publishedAt'>
    >,
  ): Promise<PropertyRecord | null>;
  deleteProperty(agencyId: string, id: string): Promise<boolean>;
  /** Slug é global: a página pública é /tour/:slug, sem a imobiliária no caminho. */
  slugTaken(slug: string, exceptId?: string): Promise<boolean>;
  getPublishedBySlug(slug: string): Promise<PropertyRecord | null>;
  createVisitEvent(
    input: Omit<VisitEvent, 'id' | 'createdAt'>,
  ): Promise<VisitEvent>;
  /** Eventos da imobiliária, do mais antigo ao mais recente. */
  listVisitEvents(agencyId: string): Promise<VisitEvent[]>;
  createLead(
    input: Omit<Lead, 'id' | 'createdAt' | 'updatedAt' | 'status'> & { status?: LeadStatus },
  ): Promise<Lead>;
  /** Leads da imobiliária, do mais recente ao mais antigo. */
  listLeads(agencyId: string): Promise<Lead[]>;
  updateLeadStatus(agencyId: string, id: string, status: LeadStatus): Promise<Lead | null>;
  deleteLead(agencyId: string, id: string): Promise<boolean>;
  /** Exclui a imobiliária e tudo dela (usuários, imóveis, leads, métricas). */
  deleteAgency(id: string): Promise<boolean>;
  /** Retenção: apaga eventos e leads anteriores aos cortes informados. */
  purgeExpired(cutoffs: { eventsBefore: Date; leadsBefore: Date }): Promise<{ events: number; leads: number }>;
  ping(): Promise<boolean>;
}

const now = () => new Date().toISOString();

export class MemoryStore implements Store {
  agencies = new Map<string, Agency>();
  users = new Map<string, User>();
  properties = new Map<string, PropertyRecord>();
  visitEvents: VisitEvent[] = [];
  leads = new Map<string, Lead>();

  async createAgency(name: string, contactEmail: string | null = null) {
    const agency: Agency = {
      id: randomUUID(),
      name,
      contactEmail,
      contactPhone: null,
      subscription: trialSubscription(),
      createdAt: now(),
    };
    this.agencies.set(agency.id, agency);
    return agency;
  }
  async updateAgency(
    id: string,
    patch: Partial<Pick<Agency, 'name' | 'contactEmail' | 'contactPhone'>>,
  ) {
    const current = this.agencies.get(id);
    if (!current) return null;
    const updated = { ...current, ...patch };
    this.agencies.set(id, updated);
    return updated;
  }
  async updateSubscription(id: string, subscription: Subscription) {
    const current = this.agencies.get(id);
    if (!current) return null;
    const updated = { ...current, subscription };
    this.agencies.set(id, updated);
    return updated;
  }
  async createUser(input: Omit<User, 'id' | 'createdAt'>) {
    const user = { ...input, id: randomUUID(), createdAt: now() };
    this.users.set(user.id, user);
    return user;
  }
  async findUserByEmail(email: string) {
    return [...this.users.values()].find((u) => u.email === email) ?? null;
  }
  async findUserById(id: string) {
    return this.users.get(id) ?? null;
  }
  async findAgencyById(id: string) {
    return this.agencies.get(id) ?? null;
  }
  async listProperties(agencyId: string) {
    return [...this.properties.values()]
      .filter((p) => p.agencyId === agencyId)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }
  async getProperty(agencyId: string, id: string) {
    const p = this.properties.get(id);
    return p && p.agencyId === agencyId ? p : null;
  }
  async createProperty(
    input: Omit<PropertyRecord, 'id' | 'createdAt' | 'updatedAt' | 'publishedAt'> & {
      publishedAt?: string | null;
    },
  ) {
    const ts = now();
    const property: PropertyRecord = {
      ...input,
      publishedAt: input.publishedAt ?? (input.status === 'published' ? ts : null),
      id: randomUUID(),
      createdAt: ts,
      updatedAt: ts,
    };
    this.properties.set(property.id, property);
    return property;
  }
  async updateProperty(
    agencyId: string,
    id: string,
    patch: Partial<
      Pick<PropertyRecord, 'name' | 'description' | 'status' | 'slug' | 'tour' | 'publishedAt'>
    >,
  ) {
    const current = await this.getProperty(agencyId, id);
    if (!current) return null;
    const updated = { ...current, ...patch, updatedAt: now() };
    this.properties.set(id, updated);
    return updated;
  }
  async deleteProperty(agencyId: string, id: string) {
    if (!(await this.getProperty(agencyId, id))) return false;
    this.visitEvents = this.visitEvents.filter((e) => e.propertyId !== id);
    for (const lead of [...this.leads.values()]) {
      if (lead.propertyId === id) this.leads.delete(lead.id);
    }
    return this.properties.delete(id);
  }
  async slugTaken(slug: string, exceptId?: string) {
    return [...this.properties.values()].some((p) => p.slug === slug && p.id !== exceptId);
  }
  async getPublishedBySlug(slug: string) {
    return (
      [...this.properties.values()].find(
        (p) => p.slug === slug && p.status === 'published',
      ) ?? null
    );
  }
  async createVisitEvent(input: Omit<VisitEvent, 'id' | 'createdAt'>) {
    const event: VisitEvent = { ...input, id: randomUUID(), createdAt: now() };
    this.visitEvents.push(event);
    return event;
  }
  async listVisitEvents(agencyId: string) {
    return this.visitEvents.filter((e) => e.agencyId === agencyId);
  }
  async createLead(
    input: Omit<Lead, 'id' | 'createdAt' | 'updatedAt' | 'status'> & { status?: LeadStatus },
  ) {
    const ts = now();
    const lead: Lead = {
      ...input,
      consentAt: input.consentAt ?? null,
      consentVersion: input.consentVersion ?? null,
      status: input.status ?? 'new',
      id: randomUUID(),
      createdAt: ts,
      updatedAt: ts,
    };
    this.leads.set(lead.id, lead);
    return lead;
  }
  async listLeads(agencyId: string) {
    return [...this.leads.values()]
      .filter((l) => l.agencyId === agencyId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
  async updateLeadStatus(agencyId: string, id: string, status: LeadStatus) {
    const current = this.leads.get(id);
    if (!current || current.agencyId !== agencyId) return null;
    const updated = { ...current, status, updatedAt: now() };
    this.leads.set(id, updated);
    return updated;
  }
  async deleteLead(agencyId: string, id: string) {
    const current = this.leads.get(id);
    if (!current || current.agencyId !== agencyId) return false;
    return this.leads.delete(id);
  }
  async deleteAgency(id: string) {
    if (!this.agencies.delete(id)) return false;
    for (const user of [...this.users.values()]) if (user.agencyId === id) this.users.delete(user.id);
    for (const property of [...this.properties.values()]) {
      if (property.agencyId === id) this.properties.delete(property.id);
    }
    for (const lead of [...this.leads.values()]) if (lead.agencyId === id) this.leads.delete(lead.id);
    this.visitEvents = this.visitEvents.filter((e) => e.agencyId !== id);
    return true;
  }
  async purgeExpired(cutoffs: { eventsBefore: Date; leadsBefore: Date }) {
    const beforeEvents = this.visitEvents.length;
    this.visitEvents = this.visitEvents.filter(
      (e) => new Date(e.createdAt).getTime() >= cutoffs.eventsBefore.getTime(),
    );
    let leads = 0;
    for (const lead of [...this.leads.values()]) {
      if (new Date(lead.createdAt).getTime() < cutoffs.leadsBefore.getTime()) {
        this.leads.delete(lead.id);
        leads += 1;
      }
    }
    return { events: beforeEvents - this.visitEvents.length, leads };
  }
  async ping() {
    return true;
  }
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS agencies (
  id UUID PRIMARY KEY, name TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE agencies ADD COLUMN IF NOT EXISTS contact_email TEXT;
ALTER TABLE agencies ADD COLUMN IF NOT EXISTS contact_phone TEXT;
ALTER TABLE agencies ADD COLUMN IF NOT EXISTS subscription JSONB;
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY,
  agency_id UUID NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
  name TEXT NOT NULL, email TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS properties (
  id UUID PRIMARY KEY,
  agency_id UUID NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
  name TEXT NOT NULL, description TEXT,
  status TEXT NOT NULL DEFAULT 'draft',
  slug TEXT NOT NULL, tour JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (agency_id, slug)
);
ALTER TABLE properties ADD COLUMN IF NOT EXISTS published_at TIMESTAMPTZ;
DO $$ BEGIN
  CREATE UNIQUE INDEX IF NOT EXISTS properties_slug_unique ON properties (slug);
EXCEPTION WHEN unique_violation THEN
  RAISE NOTICE 'slugs duplicados entre imobiliarias: indice global nao criado';
END $$;
CREATE TABLE IF NOT EXISTS visit_events (
  id UUID PRIMARY KEY,
  agency_id UUID NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
  property_id UUID NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  session_id TEXT NOT NULL,
  room_id TEXT,
  room_name TEXT,
  source TEXT NOT NULL DEFAULT 'direto',
  duration_seconds INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS visit_events_agency_idx ON visit_events (agency_id, created_at);
CREATE INDEX IF NOT EXISTS visit_events_property_idx ON visit_events (property_id, type, created_at);
CREATE TABLE IF NOT EXISTS leads (
  id UUID PRIMARY KEY,
  agency_id UUID NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
  property_id UUID NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT,
  message TEXT,
  source TEXT NOT NULL DEFAULT 'direto',
  status TEXT NOT NULL DEFAULT 'new',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS leads_agency_idx ON leads (agency_id, created_at DESC);
ALTER TABLE leads ADD COLUMN IF NOT EXISTS consent_at TIMESTAMPTZ;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS consent_version TEXT;
`;

type Row = Record<string, unknown>;
const agencyOf = (r: Row): Agency => ({
  id: String(r.id),
  name: String(r.name),
  contactEmail: (r.contact_email as string | null) ?? null,
  contactPhone: (r.contact_phone as string | null) ?? null,
  subscription: (r.subscription as Subscription | null) ?? trialSubscription(),
  createdAt: new Date(r.created_at as string).toISOString(),
});
const userOf = (r: Row): User => ({
  id: String(r.id),
  agencyId: String(r.agency_id),
  name: String(r.name),
  email: String(r.email),
  passwordHash: String(r.password_hash),
  createdAt: new Date(r.created_at as string).toISOString(),
});
const propertyOf = (r: Row): PropertyRecord => ({
  id: String(r.id),
  agencyId: String(r.agency_id),
  name: String(r.name),
  description: (r.description as string | null) ?? null,
  status: r.status as PropertyStatus,
  slug: String(r.slug),
  tour: r.tour,
  publishedAt: r.published_at ? new Date(r.published_at as string).toISOString() : null,
  createdAt: new Date(r.created_at as string).toISOString(),
  updatedAt: new Date(r.updated_at as string).toISOString(),
});

const visitEventOf = (r: Row): VisitEvent => ({
  id: String(r.id),
  agencyId: String(r.agency_id),
  propertyId: String(r.property_id),
  type: r.type as VisitEventType,
  sessionId: String(r.session_id),
  roomId: (r.room_id as string | null) ?? null,
  roomName: (r.room_name as string | null) ?? null,
  source: String(r.source ?? 'direto'),
  durationSeconds: r.duration_seconds === null || r.duration_seconds === undefined
    ? null
    : Number(r.duration_seconds),
  createdAt: new Date(r.created_at as string).toISOString(),
});
const leadOf = (r: Row): Lead => ({
  id: String(r.id),
  agencyId: String(r.agency_id),
  propertyId: String(r.property_id),
  name: String(r.name),
  phone: String(r.phone),
  email: (r.email as string | null) ?? null,
  message: (r.message as string | null) ?? null,
  source: String(r.source ?? 'direto'),
  status: r.status as LeadStatus,
  consentAt: r.consent_at ? new Date(r.consent_at as string).toISOString() : null,
  consentVersion: (r.consent_version as string | null) ?? null,
  createdAt: new Date(r.created_at as string).toISOString(),
  updatedAt: new Date(r.updated_at as string).toISOString(),
});

export class PgStore implements Store {
  private pool: pg.Pool;
  private ready: Promise<void>;

  constructor(connectionString: string) {
    // Banco remoto só com TLS verificado; localhost (desenvolvimento) sem TLS.
    let ssl: { rejectUnauthorized: boolean } | undefined;
    try {
      const url = new URL(connectionString);
      const local = ['localhost', '127.0.0.1', '::1'].includes(url.hostname);
      if (!local) ssl = { rejectUnauthorized: true };
    } catch {
      ssl = { rejectUnauthorized: true };
    }
    this.pool = new pg.Pool({
      connectionString,
      ssl,
      max: 10,
      connectionTimeoutMillis: 10_000,
      idleTimeoutMillis: 30_000,
      statement_timeout: 15_000,
    });
    this.ready = this.pool.query(SCHEMA).then(() => undefined);
  }

  private async q(text: string, params: unknown[] = []) {
    await this.ready;
    return this.pool.query(text, params as never[]);
  }

  async createAgency(name: string, contactEmail: string | null = null) {
    const { rows } = await this.q(
      'INSERT INTO agencies (id, name, contact_email, subscription) VALUES ($1, $2, $3, $4) RETURNING *',
      [randomUUID(), name, contactEmail, JSON.stringify(trialSubscription())],
    );
    return agencyOf(rows[0]);
  }
  async updateAgency(
    id: string,
    patch: Partial<Pick<Agency, 'name' | 'contactEmail' | 'contactPhone'>>,
  ) {
    const current = await this.findAgencyById(id);
    if (!current) return null;
    const next = { ...current, ...patch };
    const { rows } = await this.q(
      'UPDATE agencies SET name=$2, contact_email=$3, contact_phone=$4 WHERE id=$1 RETURNING *',
      [id, next.name, next.contactEmail, next.contactPhone],
    );
    return rows[0] ? agencyOf(rows[0]) : null;
  }
  async updateSubscription(id: string, subscription: Subscription) {
    const { rows } = await this.q(
      'UPDATE agencies SET subscription=$2 WHERE id=$1 RETURNING *',
      [id, JSON.stringify(subscription)],
    );
    return rows[0] ? agencyOf(rows[0]) : null;
  }
  async createUser(input: Omit<User, 'id' | 'createdAt'>) {
    const { rows } = await this.q(
      'INSERT INTO users (id, agency_id, name, email, password_hash) VALUES ($1,$2,$3,$4,$5) RETURNING *',
      [randomUUID(), input.agencyId, input.name, input.email, input.passwordHash],
    );
    return userOf(rows[0]);
  }
  async findUserByEmail(email: string) {
    const { rows } = await this.q('SELECT * FROM users WHERE email = $1', [email]);
    return rows[0] ? userOf(rows[0]) : null;
  }
  async findUserById(id: string) {
    const { rows } = await this.q('SELECT * FROM users WHERE id = $1', [id]);
    return rows[0] ? userOf(rows[0]) : null;
  }
  async findAgencyById(id: string) {
    const { rows } = await this.q('SELECT * FROM agencies WHERE id = $1', [id]);
    return rows[0] ? agencyOf(rows[0]) : null;
  }
  async listProperties(agencyId: string) {
    const { rows } = await this.q(
      'SELECT * FROM properties WHERE agency_id = $1 ORDER BY updated_at DESC',
      [agencyId],
    );
    return rows.map(propertyOf);
  }
  async getProperty(agencyId: string, id: string) {
    const { rows } = await this.q(
      'SELECT * FROM properties WHERE agency_id = $1 AND id = $2',
      [agencyId, id],
    );
    return rows[0] ? propertyOf(rows[0]) : null;
  }
  async createProperty(
    input: Omit<PropertyRecord, 'id' | 'createdAt' | 'updatedAt' | 'publishedAt'> & {
      publishedAt?: string | null;
    },
  ) {
    const { rows } = await this.q(
      `INSERT INTO properties (id, agency_id, name, description, status, slug, tour, published_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
      [
        randomUUID(),
        input.agencyId,
        input.name,
        input.description,
        input.status,
        input.slug,
        JSON.stringify(input.tour),
        input.publishedAt ?? (input.status === 'published' ? new Date().toISOString() : null),
      ],
    );
    return propertyOf(rows[0]);
  }
  async updateProperty(
    agencyId: string,
    id: string,
    patch: Partial<
      Pick<PropertyRecord, 'name' | 'description' | 'status' | 'slug' | 'tour' | 'publishedAt'>
    >,
  ) {
    const current = await this.getProperty(agencyId, id);
    if (!current) return null;
    const next = { ...current, ...patch };
    const { rows } = await this.q(
      `UPDATE properties SET name=$3, description=$4, status=$5, slug=$6, tour=$7, published_at=$8, updated_at=now()
       WHERE agency_id=$1 AND id=$2 RETURNING *`,
      [
        agencyId,
        id,
        next.name,
        next.description,
        next.status,
        next.slug,
        JSON.stringify(next.tour),
        next.publishedAt,
      ],
    );
    return rows[0] ? propertyOf(rows[0]) : null;
  }
  async deleteProperty(agencyId: string, id: string) {
    const { rowCount } = await this.q(
      'DELETE FROM properties WHERE agency_id = $1 AND id = $2',
      [agencyId, id],
    );
    return (rowCount ?? 0) > 0;
  }
  async slugTaken(slug: string, exceptId?: string) {
    const { rows } = await this.q('SELECT 1 FROM properties WHERE slug = $1 AND id <> $2', [
      slug,
      exceptId ?? '00000000-0000-0000-0000-000000000000',
    ]);
    return rows.length > 0;
  }
  async getPublishedBySlug(slug: string) {
    const { rows } = await this.q(
      "SELECT * FROM properties WHERE slug = $1 AND status = 'published'",
      [slug],
    );
    return rows[0] ? propertyOf(rows[0]) : null;
  }
  async createVisitEvent(input: Omit<VisitEvent, 'id' | 'createdAt'>) {
    const { rows } = await this.q(
      `INSERT INTO visit_events
         (id, agency_id, property_id, type, session_id, room_id, room_name, source, duration_seconds)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
      [
        randomUUID(),
        input.agencyId,
        input.propertyId,
        input.type,
        input.sessionId,
        input.roomId,
        input.roomName,
        input.source,
        input.durationSeconds,
      ],
    );
    return visitEventOf(rows[0]);
  }
  async listVisitEvents(agencyId: string) {
    const { rows } = await this.q(
      'SELECT * FROM visit_events WHERE agency_id = $1 ORDER BY created_at ASC',
      [agencyId],
    );
    return rows.map(visitEventOf);
  }
  async createLead(
    input: Omit<Lead, 'id' | 'createdAt' | 'updatedAt' | 'status'> & { status?: LeadStatus },
  ) {
    const { rows } = await this.q(
      `INSERT INTO leads (id, agency_id, property_id, name, phone, email, message, source, status, consent_at, consent_version)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *`,
      [
        randomUUID(),
        input.agencyId,
        input.propertyId,
        input.name,
        input.phone,
        input.email,
        input.message,
        input.source,
        input.status ?? 'new',
        input.consentAt ?? null,
        input.consentVersion ?? null,
      ],
    );
    return leadOf(rows[0]);
  }
  async listLeads(agencyId: string) {
    const { rows } = await this.q(
      'SELECT * FROM leads WHERE agency_id = $1 ORDER BY created_at DESC',
      [agencyId],
    );
    return rows.map(leadOf);
  }
  async updateLeadStatus(agencyId: string, id: string, status: LeadStatus) {
    const { rows } = await this.q(
      'UPDATE leads SET status=$3, updated_at=now() WHERE agency_id=$1 AND id=$2 RETURNING *',
      [agencyId, id, status],
    );
    return rows[0] ? leadOf(rows[0]) : null;
  }
  async deleteLead(agencyId: string, id: string) {
    const { rowCount } = await this.q('DELETE FROM leads WHERE agency_id = $1 AND id = $2', [
      agencyId,
      id,
    ]);
    return (rowCount ?? 0) > 0;
  }
  async deleteAgency(id: string) {
    // Usuários, imóveis, leads e eventos caem por ON DELETE CASCADE.
    const { rowCount } = await this.q('DELETE FROM agencies WHERE id = $1', [id]);
    return (rowCount ?? 0) > 0;
  }
  async purgeExpired(cutoffs: { eventsBefore: Date; leadsBefore: Date }) {
    const events = await this.q('DELETE FROM visit_events WHERE created_at < $1', [
      cutoffs.eventsBefore.toISOString(),
    ]);
    const leads = await this.q('DELETE FROM leads WHERE created_at < $1', [
      cutoffs.leadsBefore.toISOString(),
    ]);
    return { events: events.rowCount ?? 0, leads: leads.rowCount ?? 0 };
  }
  async ping() {
    try {
      await this.q('SELECT 1');
      return true;
    } catch {
      return false;
    }
  }
}
