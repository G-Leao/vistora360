# Vistora360

**Visitas virtuais 360° a partir da planta baixa do imóvel.**

Carregue a planta, adicione a foto 360° de cada cômodo, ligue as portas, e qualquer pessoa pode andar pela casa pelo celular, tocando nos marcadores da planta ou nas passagens dentro das fotos. Sem instalar nada: no modo local os tours ficam salvos no aparelho e podem ser exportados em um arquivo; no painel da imobiliária, cada imóvel fica salvo na conta da empresa.

![React](https://img.shields.io/badge/React-19-61dafb?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178c6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-6-646cff?logo=vite&logoColor=white)
![Testes](https://img.shields.io/badge/testes-70%20passando-brightgreen)
![Licença](https://img.shields.io/badge/licen%C3%A7a-MIT-blue)

## O que ele faz

- **Tour 360° de verdade**: visualizador panorâmico em WebGL (shader próprio, sem biblioteca de panorama): arraste para olhar ao redor, pinça ou roda do mouse para zoom, rotação automática e tela cheia.
- **Planta baixa interativa**: envie a imagem da planta ou use a planta desenhada; cada cômodo é um marcador clicável e o minimapa mostra onde você está, com cone de visão que gira conforme você olha.
- **Portas dentro da foto**: hotspots posicionados no panorama levam de um cômodo ao outro com transição suave, como andar pela casa.
- **Editor completo**: upload de planta e fotos, arrastar marcadores sobre a planta, criar/excluir cômodos, criar portas tocando no ponto da passagem, definir a vista inicial de cada cômodo.
- **Casa de demonstração**: o Apartamento Aurora vem pronto (4 cômodos) para testar na hora.
- **Persistência local**: tours salvos no navegador (localStorage), com fotos reduzidas automaticamente para caber no armazenamento.
- **Exportar / importar**: o tour inteiro vira um arquivo `.vistora360.json` que pode ser enviado e aberto em outro aparelho.
- **Painel da imobiliária (Fase 1)**: cadastro da empresa, login e CRUD de imóveis na API (Node + Express + PostgreSQL), com o editor 360° sincronizando na conta. Plano completo em [docs/PLANO.md](docs/PLANO.md).
- **Tour público por link (Fase 2)**: publicar/despublicar o imóvel no painel e colar o link `/tour/:slug` no anúncio: página pública sem login, bonita no celular, com dados do imóvel, cômodos e contato da imobiliária (WhatsApp/e-mail). Botões de copiar link e compartilhar no WhatsApp, metadados Open Graph/Twitter e endpoint `/share/:slug` na API para a prévia do link em redes sociais.
- **Planos e assinatura (Fase 3)**: Essencial (5 imóveis publicados), Profissional (20) e Imobiliária (sem limite), com teste de 14 dias, limite aplicado ao publicar, página de planos no painel e checkout preparado para o Mercado Pago. Sem a chave real do provedor, o checkout roda em modo demonstração honesto: nenhuma cobrança e o plano não muda.
- **Métricas e leads (Fase 4)**: o tour público registra visita anônima (sessão deduplicada, sem IP), cômodos vistos, clique no WhatsApp, tempo de permanência e origem do clique (`?utm_source=instagram` no link do anúncio). O formulário "Tenho interesse" cai na caixa de leads do painel, com validação de telefone, autorização de contato e status novo/contatado/arquivado; o painel mostra visitas, visitantes únicos, conversão e tempo médio por imóvel.
- **Relatório por período e planilha de leads (Fase 5, parte 1)**: no painel eu escolho a janela do relatório (7, 30 ou 90 dias, ou o histórico todo) e vejo totais, métricas por imóvel e um gráfico de visitas por dia, com destaque nos dias em que entrou lead. A caixa de leads exporta para CSV pronto para o Excel em português, respeitando o filtro de status e o período escolhido.
- **Mobile-first**: pensado para o celular: gestos de toque, barra de cômodos, planta em folha deslizante.

## Como rodar

Pré-requisitos: Node.js 20+.

```bash
git clone https://github.com/G-Leao/vistora360.git
cd vistora360
npm install
npm run dev
```

Abra o endereço que o Vite mostrar (geralmente `http://localhost:5173`) e toque em **Visitar casa demo**.

### Painel da imobiliária (API)

```bash
npm run server:dev   # API em http://localhost:3333 (conta demo: demo@vistora360.dev / Demo@2026)
npm run dev          # front com proxy /api -> API local
```

Sem `DATABASE_URL`, a API roda em memória (some ao reiniciar) e já sobe com o tour público demo publicado em `/tour/apartamento-aurora`. Com `DATABASE_URL` de um PostgreSQL (ex.: Neon), as tabelas são criadas automaticamente. Variáveis em [.env.example](.env.example).

### Scripts

| Comando | O que faz |
| --- | --- |
| `npm run dev` | Servidor de desenvolvimento |
| `npm run build` | Typecheck + build de produção em `dist/` |
| `npm run preview` | Serve o build de produção |
| `npm test` | Testes unitários (Vitest) |
| `npm run typecheck` | Só a checagem de tipos (front + API) |
| `npm run server:dev` | API do painel em modo desenvolvimento |
| `npm run server:build` + `npm run server:start` | API compilada para produção |

## Como criar um tour

1. **Novo imóvel** na tela inicial.
2. Envie a **planta baixa** (imagem), ou use a planta desenhada.
3. **Novo cômodo** e envie a foto 360° dele (foto panorâmica equiretangular, a que o celular faz no modo panorama 360 ou uma câmera 360°).
4. Arraste o marcador do cômodo até o lugar certo da planta.
5. Repita para os outros cômodos e crie as **portas**: escolha o destino e toque no ponto da foto onde fica a passagem.
6. Toque em **Visitar** para andar pela casa. **Exportar** gera o arquivo para compartilhar.

## Arquitetura

```
src/
├── lib/
│   ├── types.ts      # modelo de dados (Tour, Room, Hotspot)
│   ├── math.ts       # projeção de hotspots e picking no panorama
│   ├── tour.ts       # operações do tour + exportar/importar com validação
│   ├── storage.ts    # persistência em localStorage
│   ├── image.ts      # leitura e redução de imagens enviadas
│   └── demo.ts       # casa de demonstração
├── components/
│   ├── Panorama.tsx  # visualizador 360° em WebGL + gestos
│   ├── PlanView.tsx  # planta interativa (marcadores + cone de visão)
│   ├── Viewer.tsx    # tela da visita
│   ├── Editor.tsx    # editor do tour
│   └── Library.tsx   # biblioteca de imóveis
└── App.tsx           # navegação entre telas + estado global
```

Decisões técnicas:

- **WebGL próprio em vez de biblioteca de panorama**: um fragment shader mapeia cada pixel para a foto equiretangular; a mesma matemática em `lib/math.ts` projeta os hotspots e converte toques de volta para yaw/pitch, com testes cobrindo o round-trip.
- **Modo local sem backend, painel com API**: no modo local o tour é um documento JSON e as fotos enviadas viram data URLs reduzidas, com custo zero e compartilhamento em um arquivo. No painel da imobiliária, a API em `server/` guarda contas, imóveis, métricas e leads, com PostgreSQL quando `DATABASE_URL` está configurada.

- **Estado simples**: `useState` no `App` com operações puras em `lib/tour.ts`; nada de store global para um app deste tamanho.

## Testes

```bash
npm test
```

70 testes cobrindo a geometria do panorama (projeção, picking, normalização de ângulos), as operações do tour (remover cômodo limpa hotspots, duplicar remapeia destinos, exportar/importar com validação), a API do painel (login, isolamento por imobiliária, tour público, planos e limite), o fluxo visita → lead da Fase 4 (registro de visita e cômodos, deduplicação, validação do formulário, métricas e caixa de leads isoladas por imobiliária), a origem/tempo de permanência no front e o relatório por período com exportação de leads em CSV (janela em dias de calendário de São Paulo, série diária, escape de planilha e isolamento por imobiliária).

## Segurança e privacidade

- Senha com hash bcrypt, token assinado com expiração e conferência do usuário no banco a cada requisição, isolamento de dados por imobiliária e limite de tentativas em login, cadastro, leads e webhook.
- CORS restrito ao front conhecido, cabeçalhos de segurança e CSP no front e na API, validação estrita do tour (imagem só raster em data URL, HTTPS ou demonstração interna) e corpo pequeno fora das rotas de foto.
- Com banco real ou produção, a API não sobe sem `JWT_SECRET` forte; a conta demo existe só em desenvolvimento local. Segredo nunca usa prefixo `VITE_`.
- Métrica de visita anônima, sem IP e sem cookie de rastreio, apagada após 180 dias; lead só com autorização registrada, apagado após 24 meses. Painel exporta os dados da conta e exclui lead, imóvel e conta. Páginas públicas em `/privacidade` e `/termos`; operação e incidente em [docs/OPERACAO.md](docs/OPERACAO.md) e [SECURITY.md](SECURITY.md).
- Cancelamento com assinatura real cancela a recorrência no Mercado Pago antes de marcar local; webhook confere valor e moeda no provedor e replay não estende o período.

## Limitações honestas

- Fotos comuns (não 360°) funcionam, mas a navegação fica limitada ao enquadramento da foto.
- O armazenamento local do navegador tem limite (geralmente 5 a 10 MB); tours com muitas fotos grandes devem ser exportados.
- O link público depende da API no ar (front + API + banco); o deploy do piloto ainda não foi feito.
- As fotos do tour viajam dentro do JSON (data URL); mover para storage de objetos (Supabase Storage) ficou para o piloto, com foto em data URL, a prévia social não tem `og:image`.

## Roadmap

- [x] Link compartilhável do tour (`/tour/:slug` público)
- [x] Planos com limite de imóveis publicados e checkout preparado (Mercado Pago)
- [x] Métricas por imóvel e captação de leads no tour público
- [x] Relatório por período (7/30/90 dias) com gráfico diário e exportação de leads em CSV
- [ ] Deploy do piloto (Vercel + Render + Neon) e fotos em storage de objetos
- [ ] Modo de apresentação automática (tour guiado)
- [ ] Medidas e área por cômodo na planta
- [ ] Suporte a vários andares
- [ ] PWA instalável com tours offline

## Contribuindo

Veja [CONTRIBUTING.md](CONTRIBUTING.md). Issues e pull requests são bem-vindos.

## Licença

[MIT](LICENSE) © 2026 Gustavo Leão Mota
