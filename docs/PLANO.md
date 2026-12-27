# Vistora360 — plano de evolução em etapas

Produto: plataforma de visitas virtuais 360° para imobiliárias. A imobiliária
cria a conta, cadastra cada imóvel (planta baixa + foto 360° de cada cômodo),
publica o tour e coloca o link no anúncio. O modelo é assinatura mensal por
imobiliária, com limite de imóveis por plano.

Stack: React + Vite + TypeScript (front), Node + Express + PostgreSQL (API),
piloto em custo zero (Vercel + Render + Neon + Supabase Storage quando as fotos
saírem do JSON).

## Fase 1 — Painel da imobiliária (entregue)

- API em `server/`: cadastro da imobiliária, login com JWT, CRUD de imóveis
  isolado por imobiliária (ninguém vê o imóvel do outro).
- Persistência em PostgreSQL (`DATABASE_URL`); sem banco, roda em memória com
  conta demo para testar localmente.
- Painel no front: entrar/criar conta, listar, criar, editar (editor 360°
  existente), excluir e sincronizar os imóveis com a API.
- Modo local continua funcionando sem API configurada.

## Fase 2 — Tour público por link (entregue)

- Publicar/despublicar imóvel no painel (publicar exige cômodos com foto),
  página pública `/tour/:slug` sem login, bonita no celular, com dados do
  imóvel, cômodos e contato da imobiliária (e-mail/WhatsApp editáveis).
- Copiar link, compartilhar no WhatsApp e metadados sociais: tags Open
  Graph/Twitter na página e endpoint `/share/:slug` na API para prévia em
  WhatsApp/redes (redireciona a pessoa ao tour; `PUBLIC_WEB_URL` aponta o
  front). Slug é global e não muda ao renomear imóvel publicado.
- Pendente do piloto: fotos no Supabase Storage em vez de data URL no JSON e
  deploy (front na Vercel — `vercel.json` com rewrite de SPA já incluído —,
  API no Render, banco no Neon).

## Fase 3 — Planos e assinatura (entregue)

- Planos Essencial (5 imóveis publicados, R$ 49,90/mês), Profissional
  (20, R$ 119,90/mês) e Imobiliária (sem limite, R$ 249,90/mês). Conta nova
  entra no Essencial em teste de 14 dias; rascunho não consome plano.
- Limite aplicado na API ao publicar (403 `PLAN_LIMIT_REACHED` com mensagem
  clara e uso atual), página de planos no painel com estado da assinatura,
  uso do limite e cancelamento da renovação.
- Checkout preparado para o Mercado Pago (assinatura recorrente via
  preapproval, webhook que confirma no provedor antes de ativar o plano).
  Sem `MERCADO_PAGO_ACCESS_TOKEN`, modo demonstração honesto: nenhuma
  cobrança, nenhum link fake, plano não muda.
- Fica para depois: equipe (convites e papéis dono/corretor/editor) e
  ativar a chave real do Mercado Pago no piloto.

## Fase 4 — Métricas e captação (entregue)

- Eventos anônimos de visita por imóvel (`visit_events`): abertura do tour
  (sessão deduplicada em 30 min, sem IP nem dado pessoal), entrada em cada
  cômodo, clique no WhatsApp e tempo de permanência. Origem do clique pelo
  `utm_source` do anúncio ou pelo domínio de referência.
- Formulário de interesse no tour público (nome, telefone com DDD, e-mail e
  mensagem opcionais, autorização de contato) caindo na caixa de leads do
  painel, com validação, isca anti-spam e deduplicação por telefone em 24h.
  Botão de WhatsApp do corretor no tour, também medido.
- Painel com métricas por imóvel (visitas, visitantes únicos, cômodos mais
  vistos, cliques no WhatsApp, leads, conversão, tempo médio e origens) e
  caixa de leads com filtro por status (novo/contatado/arquivado) e chamada
  direta no WhatsApp do interessado.
- Fica para depois: aviso de lead novo por e-mail/WhatsApp para a
  imobiliária.

## Fase 5 — Escala e polimento

Parte 1 entregue: relatório por período e exportação de leads.

- Relatório no painel com janela de 7, 30 ou 90 dias (ou o histórico
  todo), contando dias de calendário em America/Sao_Paulo: totais,
  métricas por imóvel e série diária de visitas com destaque nos dias
  em que entrou lead. A mesma janela vale para a métrica de um imóvel
  só (`GET /api/v1/metrics?period=7d|30d|90d|all`).
- Exportação da caixa de leads em CSV para Excel em português
  (separador ponto e vírgula, BOM, data local, texto que viraria
  fórmula neutralizado), respeitando filtro de status e período
  (`GET /api/v1/leads/export.csv`).

Próximos itens da fase:

- Domínio próprio da imobiliária, marca personalizada no tour, PWA,
  tour guiado automático, vários andares, medidas por cômodo.
- Aviso de lead novo por e-mail/WhatsApp para a imobiliária.
