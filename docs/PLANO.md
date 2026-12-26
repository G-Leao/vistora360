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

## Fase 2 — Tour público por link (esta entrega)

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

## Fase 3 — Planos e assinatura

- Limites por plano (imóveis ativos, membros da equipe), cobrança recorrente,
  página de planos e bloqueio gracioso ao atingir o limite.
- Equipe: convites e papéis (dono, corretor, editor).

## Fase 4 — Métricas e captação

- Visitas por imóvel/cômodo, tempo de permanência, origem do clique.
- Botão de WhatsApp do corretor dentro do tour e formulário de interesse
  (lead) caindo no painel da imobiliária.

## Fase 5 — Escala e polimento

- Domínio próprio da imobiliária, marca personalizada no tour, PWA,
  tour guiado automático, vários andares, medidas por cômodo.
