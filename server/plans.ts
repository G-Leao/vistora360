/** Catálogo de planos do Vistora360 (Fase 3).
 * Preços em centavos de real. O limite que vale é o de imóveis
 * PUBLICADOS ao mesmo tempo — rascunho não consome plano. */
export type PlanId = 'essencial' | 'profissional' | 'imobiliaria';

export interface Plan {
  id: PlanId;
  name: string;
  tagline: string;
  priceCents: number;
  currency: 'BRL';
  interval: 'month';
  /** Imóveis publicados ao mesmo tempo; null = sem limite prático. */
  publishedLimit: number | null;
  features: string[];
  highlighted?: boolean;
}

export const PLANS: Plan[] = [
  {
    id: 'essencial',
    name: 'Essencial',
    tagline: 'Para corretor autônomo começando com tours 360°',
    priceCents: 4990,
    currency: 'BRL',
    interval: 'month',
    publishedLimit: 5,
    features: [
      '5 imóveis publicados ao mesmo tempo',
      'Tour 360° com planta baixa interativa',
      'Link público para colar no anúncio',
      'Contato de WhatsApp na página do tour',
    ],
  },
  {
    id: 'profissional',
    name: 'Profissional',
    tagline: 'Para imobiliária com carteira ativa de imóveis',
    priceCents: 11990,
    currency: 'BRL',
    interval: 'month',
    publishedLimit: 20,
    highlighted: true,
    features: [
      '20 imóveis publicados ao mesmo tempo',
      'Tudo do Essencial',
      'Compartilhamento com prévia em redes sociais',
      'Suporte prioritário',
    ],
  },
  {
    id: 'imobiliaria',
    name: 'Imobiliária',
    tagline: 'Para operação grande, sem se preocupar com limite',
    priceCents: 24990,
    currency: 'BRL',
    interval: 'month',
    publishedLimit: null,
    features: [
      'Imóveis publicados sem limite',
      'Tudo do Profissional',
      'Onboarding assistido da equipe',
      'Prioridade nas novidades do produto',
    ],
  },
];

export function planById(id: string | null | undefined): Plan {
  return PLANS.find((p) => p.id === id) ?? PLANS[0];
}

export type SubscriptionStatus = 'trial' | 'active' | 'past_due' | 'canceled';

export interface Subscription {
  planId: PlanId;
  status: SubscriptionStatus;
  /** Fim do período atual (trial ou ciclo pago), ISO. */
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  /** Provedor de pagamento, quando houver assinatura real. */
  provider: string | null;
  providerSubscriptionId: string | null;
}

export function trialSubscription(now = new Date()): Subscription {
  const end = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000);
  return {
    planId: 'essencial',
    status: 'trial',
    currentPeriodEnd: end.toISOString(),
    cancelAtPeriodEnd: false,
    provider: null,
    providerSubscriptionId: null,
  };
}

/** Assinatura vigente permite publicar (respeitado o limite do plano). */
export function subscriptionAllowsPublishing(sub: Subscription, now = new Date()): boolean {
  if (sub.status === 'active' || sub.status === 'trial') {
    // Período vencido não publica, mesmo com status ainda não atualizado
    // pelo webhook. Sem data de fim (conta demo local), vale o status.
    return !sub.currentPeriodEnd || new Date(sub.currentPeriodEnd) > now;
  }
  return false;
}

export function formatBRL(cents: number): string {
  return (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}
