import type { Tour } from './types';

/** Base da API. Em dev, o Vite faz proxy de /api para a API local. */
export const API_URL: string =
  (import.meta.env.VITE_API_URL as string | undefined) ?? '/api/v1';

const SESSION_KEY = 'vistora360:session:v1';

export interface SubscriptionInfo {
  planId: string;
  status: 'trial' | 'active' | 'past_due' | 'canceled';
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  provider: string | null;
  providerSubscriptionId: string | null;
}

export interface AgencyInfo {
  id: string;
  name: string;
  contactEmail: string | null;
  contactPhone: string | null;
  subscription?: SubscriptionInfo;
}

export interface PlanInfo {
  id: string;
  name: string;
  tagline: string;
  priceCents: number;
  currency: 'BRL';
  interval: 'month';
  publishedLimit: number | null;
  features: string[];
  highlighted?: boolean;
}

export interface BillingInfo {
  plans: PlanInfo[];
  plan: PlanInfo;
  subscription: SubscriptionInfo;
  usage: { published: number; limit: number | null };
  checkout: { provider: string; configured: boolean; mode: 'demo' | 'real' };
}

export interface CheckoutResult {
  mode: 'demo' | 'mercado_pago';
  checkoutUrl: string | null;
  planId: string;
  message: string;
}

export interface PublicTour {
  property: {
    name: string;
    description: string | null;
    slug: string;
    roomsCount: number;
    tour: Tour;
    publishedAt: string | null;
    createdAt: string;
    updatedAt: string;
  };
  agency: { name: string; contactEmail: string | null; contactPhone: string | null } | null;
}

export interface Session {
  token: string;
  user: { id: string; name: string; email: string };
  agency: AgencyInfo | null;
}

export interface ApiProperty {
  id: string;
  name: string;
  description: string | null;
  status: 'draft' | 'published';
  slug: string;
  roomsCount: number;
  tour: Tour;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export function loadSession(): Session | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    return raw ? (JSON.parse(raw) as Session) : null;
  } catch {
    return null;
  }
}

export function saveSession(session: Session | null) {
  try {
    if (session) localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    else localStorage.removeItem(SESSION_KEY);
  } catch {
    // armazenamento indisponível: a sessão dura só nesta aba
  }
}

async function request<T>(path: string, init: RequestInit = {}, token?: string): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      ...init,
      headers: {
        'content-type': 'application/json',
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        ...init.headers,
      },
    });
  } catch {
    throw new Error('Não foi possível falar com a API. Ela está rodando?');
  }
  if (res.status === 204) return undefined as T;
  const body = (await res.json().catch(() => null)) as { error?: string } | null;
  if (!res.ok) {
    throw new Error(body?.error ?? `Erro ${res.status} na API.`);
  }
  return body as T;
}

export const api = {
  register(input: { agencyName: string; name: string; email: string; password: string }) {
    return request<Session>('/auth/register', { method: 'POST', body: JSON.stringify(input) });
  },
  login(input: { email: string; password: string }) {
    return request<Session>('/auth/login', { method: 'POST', body: JSON.stringify(input) });
  },
  async listProperties(token: string): Promise<ApiProperty[]> {
    const { properties } = await request<{ properties: ApiProperty[] }>('/properties', {}, token);
    return properties;
  },
  async createProperty(token: string, tour: Tour): Promise<ApiProperty> {
    const { property } = await request<{ property: ApiProperty }>(
      '/properties',
      { method: 'POST', body: JSON.stringify({ tour }) },
      token,
    );
    return property;
  },
  async updateProperty(token: string, id: string, tour: Tour): Promise<ApiProperty> {
    const { property } = await request<{ property: ApiProperty }>(
      `/properties/${id}`,
      { method: 'PUT', body: JSON.stringify({ tour }) },
      token,
    );
    return property;
  },
  deleteProperty(token: string, id: string) {
    return request<void>(`/properties/${id}`, { method: 'DELETE' }, token);
  },
  async setPublished(token: string, id: string, publish: boolean): Promise<ApiProperty> {
    const { property } = await request<{ property: ApiProperty }>(
      `/properties/${id}/${publish ? 'publish' : 'unpublish'}`,
      { method: 'POST' },
      token,
    );
    return property;
  },
  async updateAgency(
    token: string,
    patch: { name?: string; contactEmail?: string | null; contactPhone?: string | null },
  ): Promise<AgencyInfo> {
    const { agency } = await request<{ agency: AgencyInfo }>(
      '/agency',
      { method: 'PATCH', body: JSON.stringify(patch) },
      token,
    );
    return agency;
  },
  getBilling(token: string): Promise<BillingInfo> {
    return request<BillingInfo>('/billing', {}, token);
  },
  checkout(token: string, planId: string): Promise<CheckoutResult> {
    return request<CheckoutResult>(
      '/billing/checkout',
      { method: 'POST', body: JSON.stringify({ planId }) },
      token,
    );
  },
  cancelSubscription(token: string): Promise<{ subscription: SubscriptionInfo; message: string }> {
    return request('/billing/cancel', { method: 'POST' }, token);
  },
  getPublicTour(slug: string): Promise<PublicTour> {
    return request<PublicTour>(`/public/tours/${encodeURIComponent(slug)}`);
  },
};
