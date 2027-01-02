import type { Plan } from './plans.js';
import { isMercadoPagoCheckoutUrl } from './security.js';

/**
 * Checkout de assinatura (Fase 3).
 *
 * Provedor brasileiro preparado: Mercado Pago (assinatura recorrente via
 * API de preapproval). Sem `MERCADO_PAGO_ACCESS_TOKEN` configurado, o
 * checkout roda em MODO DEMONSTRAÇÃO honesto: nenhum link de pagamento é
 * gerado, nenhuma cobrança acontece e o plano da conta NÃO muda — a API
 * só devolve o resumo do que seria contratado. Cobrança de verdade só
 * existe com a chave real do dono do produto no ambiente.
 */
export interface CheckoutResult {
  mode: 'demo' | 'mercado_pago';
  /** Link do checkout do provedor; null no modo demonstração. */
  checkoutUrl: string | null;
  planId: string;
  message: string;
}

export interface BillingProvider {
  readonly name: string;
  readonly configured: boolean;
  createCheckout(input: {
    agencyId: string;
    agencyName: string;
    payerEmail: string;
    plan: Plan;
    backUrl: string;
  }): Promise<CheckoutResult>;
  /** Confere a assinatura no provedor (nunca confia só no webhook). */
  fetchSubscription(providerSubscriptionId: string): Promise<{
    status: string;
    externalReference: string | null;
    transactionAmount?: number | null;
    currencyId?: string | null;
    nextPaymentDate?: string | null;
  } | null>;
  /** Cancela a recorrência no provedor; sem isso a cobrança continuaria. */
  cancelSubscription(providerSubscriptionId: string): Promise<void>;
}

export class DemoBillingProvider implements BillingProvider {
  readonly name = 'demo';
  readonly configured = false;

  async createCheckout(input: {
    agencyId: string;
    agencyName: string;
    payerEmail: string;
    plan: Plan;
    backUrl: string;
  }): Promise<CheckoutResult> {
    return {
      mode: 'demo',
      checkoutUrl: null,
      planId: input.plan.id,
      message:
        'Modo demonstração: o pagamento ainda não está conectado, então nenhuma cobrança foi feita e o plano da conta não mudou. Configure MERCADO_PAGO_ACCESS_TOKEN na API para ativar o checkout real.',
    };
  }

  async fetchSubscription(_providerSubscriptionId: string): Promise<null> {
    return null;
  }

  async cancelSubscription(_providerSubscriptionId: string): Promise<void> {
    // Modo demonstração: não existe recorrência para cancelar.
  }
}

export class MercadoPagoBillingProvider implements BillingProvider {
  readonly name = 'mercado_pago';
  readonly configured = true;

  constructor(
    private accessToken: string,
    private fetchFn: typeof fetch = fetch,
  ) {}

  async createCheckout(input: {
    agencyId: string;
    agencyName: string;
    payerEmail: string;
    plan: Plan;
    backUrl: string;
  }): Promise<CheckoutResult> {
    const res = await this.fetchFn('https://api.mercadopago.com/preapproval', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${this.accessToken}`,
      },
      body: JSON.stringify({
        reason: `Vistora360 ${input.plan.name} — ${input.agencyName}`,
        external_reference: `${input.agencyId}:${input.plan.id}`,
        payer_email: input.payerEmail,
        back_url: input.backUrl,
        auto_recurring: {
          frequency: 1,
          frequency_type: 'months',
          transaction_amount: input.plan.priceCents / 100,
          currency_id: 'BRL',
        },
        status: 'pending',
      }),
    });
    if (!res.ok) {
      throw new Error(`Mercado Pago recusou a criação da assinatura (HTTP ${res.status}).`);
    }
    const body = (await res.json()) as { init_point?: string };
    if (!body.init_point || !isMercadoPagoCheckoutUrl(body.init_point)) {
      throw new Error('Mercado Pago não devolveu um link de checkout válido.');
    }
    return {
      mode: 'mercado_pago',
      checkoutUrl: body.init_point,
      planId: input.plan.id,
      message: 'Checkout criado no Mercado Pago. O plano muda quando o pagamento for confirmado.',
    };
  }

  async fetchSubscription(providerSubscriptionId: string) {
    const res = await this.fetchFn(
      `https://api.mercadopago.com/preapproval/${encodeURIComponent(providerSubscriptionId)}`,
      { headers: { authorization: `Bearer ${this.accessToken}` } },
    );
    if (!res.ok) return null;
    const body = (await res.json()) as {
      status?: string;
      external_reference?: string;
      next_payment_date?: string;
      auto_recurring?: { transaction_amount?: number; currency_id?: string };
    };
    return {
      status: body.status ?? 'unknown',
      externalReference: body.external_reference ?? null,
      transactionAmount: body.auto_recurring?.transaction_amount ?? null,
      currencyId: body.auto_recurring?.currency_id ?? null,
      nextPaymentDate: body.next_payment_date ?? null,
    };
  }

  async cancelSubscription(providerSubscriptionId: string): Promise<void> {
    const res = await this.fetchFn(
      `https://api.mercadopago.com/preapproval/${encodeURIComponent(providerSubscriptionId)}`,
      {
        method: 'PUT',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${this.accessToken}`,
        },
        body: JSON.stringify({ status: 'cancelled' }),
      },
    );
    if (!res.ok) {
      throw new Error(`Mercado Pago não confirmou o cancelamento (HTTP ${res.status}).`);
    }
  }
}

export function billingProviderFromEnv(env: NodeJS.ProcessEnv = process.env): BillingProvider {
  const token = env.MERCADO_PAGO_ACCESS_TOKEN?.trim();
  return token ? new MercadoPagoBillingProvider(token) : new DemoBillingProvider();
}
