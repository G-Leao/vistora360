import { describe, expect, it, vi } from 'vitest';
import { DemoBillingProvider, MercadoPagoBillingProvider } from './billing.js';
import { PLANS, planById, subscriptionAllowsPublishing, trialSubscription } from './plans.js';

describe('planos (Fase 3)', () => {
  it('catálogo tem Essencial, Profissional e Imobiliária com limites crescentes', () => {
    expect(PLANS.map((p) => p.id)).toEqual(['essencial', 'profissional', 'imobiliaria']);
    expect(planById('essencial').publishedLimit).toBe(5);
    expect(planById('profissional').publishedLimit).toBe(20);
    expect(planById('imobiliaria').publishedLimit).toBeNull();
    expect(planById('desconhecido').id).toBe('essencial');
  });

  it('trial vigente publica; trial vencido e cancelado não', () => {
    const trial = trialSubscription(new Date('2026-12-26T12:00:00Z'));
    expect(subscriptionAllowsPublishing(trial, new Date('2026-12-27T12:00:00Z'))).toBe(true);
    expect(subscriptionAllowsPublishing(trial, new Date('2027-02-01T12:00:00Z'))).toBe(false);
    expect(subscriptionAllowsPublishing({ ...trial, status: 'active' })).toBe(true);
    expect(subscriptionAllowsPublishing({ ...trial, status: 'canceled' })).toBe(false);
    expect(subscriptionAllowsPublishing({ ...trial, status: 'past_due' })).toBe(false);
  });
});

describe('checkout (Fase 3)', () => {
  it('modo demonstração não gera link nem finge cobrança', async () => {
    const provider = new DemoBillingProvider();
    const result = await provider.createCheckout({
      agencyId: 'a1',
      agencyName: 'Imobiliária Teste',
      payerEmail: 'ana@imobiliaria.dev',
      plan: planById('profissional'),
      backUrl: 'https://vistora360.vercel.app/?assinatura=retorno',
    });
    expect(result.mode).toBe('demo');
    expect(result.checkoutUrl).toBeNull();
    expect(result.message).toContain('nenhuma cobrança foi feita');
    expect(await provider.fetchSubscription('x')).toBeNull();
  });

  it('Mercado Pago cria preapproval mensal em BRL e devolve init_point', async () => {
    const fetchFn = vi.fn(async () =>
      Response.json({ id: 'pre-1', init_point: 'https://www.mercadopago.com.br/checkout/pre-1' }),
    );
    const provider = new MercadoPagoBillingProvider('token-de-teste', fetchFn as typeof fetch);
    const result = await provider.createCheckout({
      agencyId: 'a1',
      agencyName: 'Imobiliária Teste',
      payerEmail: 'ana@imobiliaria.dev',
      plan: planById('profissional'),
      backUrl: 'https://vistora360.vercel.app/?assinatura=retorno',
    });
    expect(result.mode).toBe('mercado_pago');
    expect(result.checkoutUrl).toContain('mercadopago');
    const [, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    const body = JSON.parse(String(init.body));
    expect(body.external_reference).toBe('a1:profissional');
    expect(body.auto_recurring).toMatchObject({
      frequency: 1,
      frequency_type: 'months',
      transaction_amount: 119.9,
      currency_id: 'BRL',
    });
  });

  it('Mercado Pago recusando vira erro claro, sem link fake', async () => {
    const fetchFn = vi.fn(async () => new Response('erro', { status: 400 }));
    const provider = new MercadoPagoBillingProvider('token-de-teste', fetchFn as typeof fetch);
    await expect(
      provider.createCheckout({
        agencyId: 'a1',
        agencyName: 'Imobiliária Teste',
        payerEmail: 'ana@imobiliaria.dev',
        plan: planById('essencial'),
        backUrl: 'https://vistora360.vercel.app/',
      }),
    ).rejects.toThrow('Mercado Pago recusou');
  });
});
