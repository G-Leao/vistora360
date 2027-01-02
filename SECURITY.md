# Segurança

## Reportar vulnerabilidade

Não abra issue pública com detalhe explorável. Use o canal privado de
segurança do repositório no GitHub (Security → Report a vulnerability),
quando habilitado, ou contato direto com o mantenedor. Inclua rota afetada,
passo a passo de reprodução e impacto observado, sem dados reais de terceiros.

## Regras do projeto

- Segredo real (JWT_SECRET, DATABASE_URL, MERCADO_PAGO_ACCESS_TOKEN) vive só
  no painel do servidor. Nada com prefixo VITE_ pode ser segredo: tudo que
  começa com VITE_ vai para o navegador.
- Com banco real ou NODE_ENV=production, a API não sobe sem JWT_SECRET de
  pelo menos 32 caracteres.
- Conta demo com senha conhecida existe apenas em desenvolvimento local, sem
  banco e fora de produção.
- Checkout sem chave real roda em modo demonstração: não cobra e não muda o
  plano. Preço e limite vêm sempre do catálogo do servidor.
- Webhook de pagamento nunca é confiável sozinho: a assinatura é conferida no
  provedor, com valor e moeda comparados ao catálogo.

## Resposta a incidente

1. Contenha: revogue a chave ou segredo vazado no painel do provedor e no
   servidor, e force novo login trocando o JWT_SECRET se houver suspeita de
   token forjado.
2. Preserve evidência: logs de acesso da API (método, caminho, status, tempo,
   sem dado pessoal) e logs do provedor de hospedagem e do banco.
3. Avalie alcance: quais contas, leads e períodos foram afetados.
4. Comunique titulares afetados e a ANPD quando houver risco ou dano
   relevante, nos termos da LGPD, registrando o que foi feito e quando.
5. Corrija a causa, adicione teste de regressão e só então reative o serviço
   afetado.
