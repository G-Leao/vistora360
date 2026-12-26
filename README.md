# Vistora360

**Visitas virtuais 360° a partir da planta baixa do imóvel.**

Carregue a planta, adicione a foto 360° de cada cômodo, ligue as portas — e qualquer pessoa pode andar pela casa pelo celular, tocando nos marcadores da planta ou nas passagens dentro das fotos. Sem instalar nada, sem backend: os tours ficam salvos no aparelho e podem ser exportados em um arquivo para compartilhar.

![React](https://img.shields.io/badge/React-19-61dafb?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178c6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-6-646cff?logo=vite&logoColor=white)
![Testes](https://img.shields.io/badge/testes-17%20passando-brightgreen)
![Licença](https://img.shields.io/badge/licen%C3%A7a-MIT-blue)

## O que ele faz

- **Tour 360° de verdade** — visualizador panorâmico em WebGL (shader próprio, sem biblioteca de panorama): arraste para olhar ao redor, pinça ou roda do mouse para zoom, rotação automática e tela cheia.
- **Planta baixa interativa** — envie a imagem da planta ou use a planta desenhada; cada cômodo é um marcador clicável e o minimapa mostra onde você está, com cone de visão que gira conforme você olha.
- **Portas dentro da foto** — hotspots posicionados no panorama levam de um cômodo ao outro com transição suave, como andar pela casa.
- **Editor completo** — upload de planta e fotos, arrastar marcadores sobre a planta, criar/excluir cômodos, criar portas tocando no ponto da passagem, definir a vista inicial de cada cômodo.
- **Casa de demonstração** — o Apartamento Aurora vem pronto (4 cômodos) para testar na hora.
- **Persistência local** — tours salvos no navegador (localStorage), com fotos reduzidas automaticamente para caber no armazenamento.
- **Exportar / importar** — o tour inteiro vira um arquivo `.vistora360.json` que pode ser enviado e aberto em outro aparelho.
- **Mobile-first** — pensado para o celular: gestos de toque, barra de cômodos, planta em folha deslizante.

## Como rodar

Pré-requisitos: Node.js 20+.

```bash
git clone https://github.com/G-Leao/vistora360.git
cd vistora360
npm install
npm run dev
```

Abra o endereço que o Vite mostrar (geralmente `http://localhost:5173`) e toque em **Visitar casa demo**.

### Scripts

| Comando | O que faz |
| --- | --- |
| `npm run dev` | Servidor de desenvolvimento |
| `npm run build` | Typecheck + build de produção em `dist/` |
| `npm run preview` | Serve o build de produção |
| `npm test` | Testes unitários (Vitest) |
| `npm run typecheck` | Só a checagem de tipos |

## Como criar um tour

1. **Novo imóvel** na tela inicial.
2. Envie a **planta baixa** (imagem) — ou use a planta desenhada.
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

- **WebGL próprio em vez de biblioteca de panorama** — um fragment shader mapeia cada pixel para a foto equiretangular; a mesma matemática em `lib/math.ts` projeta os hotspots e converte toques de volta para yaw/pitch, com testes cobrindo o round-trip.
- **Sem backend** — o tour é um documento JSON; fotos enviadas viram data URLs reduzidas. Isso mantém o custo zero e o compartilhamento simples (um arquivo), ao preço do limite de armazenamento do navegador.
- **Estado simples** — `useState` no `App` com operações puras em `lib/tour.ts`; nada de store global para um app deste tamanho.

## Testes

```bash
npm test
```

17 testes cobrindo a geometria do panorama (projeção, picking, normalização de ângulos) e as operações do tour (remover cômodo limpa hotspots, duplicar remapeia destinos, exportar/importar com validação e descarte de referências quebradas).

## Limitações honestas

- Fotos comuns (não 360°) funcionam, mas a navegação fica limitada ao enquadramento da foto.
- O armazenamento local do navegador tem limite (geralmente 5–10 MB); tours com muitas fotos grandes devem ser exportados.
- Ainda não há link público compartilhável — o compartilhamento é pelo arquivo exportado.

## Roadmap

- [ ] Link compartilhável do tour (hospedagem do JSON + fotos)
- [ ] Modo de apresentação automática (tour guiado)
- [ ] Medidas e área por cômodo na planta
- [ ] Suporte a vários andares
- [ ] PWA instalável com tours offline

## Contribuindo

Veja [CONTRIBUTING.md](CONTRIBUTING.md). Issues e pull requests são bem-vindos.

## Licença

[MIT](LICENSE) © 2026 Gustavo Leão Mota
