# Contribuindo com o Vistora360

Obrigado pelo interesse! Este é um projeto pequeno e direto.

## Rodando localmente

```bash
npm install
npm run dev
```

## Antes de abrir um pull request

```bash
npm run typecheck
npm test
npm run build
```

Os três precisam passar. Se a sua mudança mexe na geometria do panorama
(`src/lib/math.ts`) ou nas operações do tour (`src/lib/tour.ts`), adicione
ou ajuste os testes correspondentes.

## Convenções

- Commits no padrão [Conventional Commits](https://www.conventionalcommits.org/pt-br/)
  (`feat:`, `fix:`, `docs:`...).
- Interface em português brasileiro, ícones do Lucide, sem emojis na UI.
- Sem dependências novas sem justificar no PR — o visualizador 360° é
  WebGL próprio de propósito.

## Reportando problemas

Abra uma issue descrevendo o que você fez, o que esperava e o que aconteceu.
Se for um tour que não importa, anexe o arquivo `.vistora360.json` se puder.
