# Operação, privacidade e conformidade

Estado em 1º de janeiro de 2027: piloto ainda sem deploy de produção
confirmado e checkout em modo demonstração, sem cobrança real.

## Dados e retenção

| Dado | Finalidade | Base legal | Retenção |
| --- | --- | --- | --- |
| Conta da imobiliária | Operar painel e plano | Execução de contrato | Até a exclusão da conta |
| Imóveis e tours | Publicar visita virtual | Execução de contrato | Até excluir imóvel ou conta |
| Evento anônimo de visita | Métrica do anúncio | Legítimo interesse, minimizado | 180 dias, apagamento automático |
| Lead com autorização | Contato sobre o imóvel | Consentimento registrado | 24 meses, apagamento automático |

Direitos no produto: exportar dados da conta em JSON, excluir lead, imóvel e
conta (com senha) no painel. Páginas públicas: `/privacidade` e `/termos`.

## Operadores

Hospedagem do front e da API, PostgreSQL gerenciado e, quando ativado,
Mercado Pago para pagamento. Google Fonts entrega a fonte da página. WhatsApp
é canal escolhido pelo visitante. Antes da cobrança real: publicar
identificação completa do fornecedor, canal formal de atendimento e
privacidade, e confirmar contratos/termos de tratamento com cada operador.

## Backup e recuperação

Responsabilidade do ambiente de produção, ainda a configurar no piloto:

- Ativar backup automático/PITR do PostgreSQL gerenciado e testar restauração
  em banco separado antes de vender o primeiro plano.
- Guardar segredos só no painel do servidor; rotação de JWT_SECRET invalida
  todas as sessões e exige novo login.
- Exportação JSON da conta é portabilidade do cliente, não substitui backup.

## Monitoramento

- `GET /api/v1/health` responde 503 se o banco não responder; ligar um
  monitor externo de uptime nesse endereço quando houver deploy.
- Logs da API são estruturados e sem dado pessoal (método, caminho sem query,
  status, duração; erros só com o nome do erro).
- Revisar semanalmente atualizações de dependência (Dependabot) e alertas do
  GitHub; rodar `npm audit` em ambiente com acesso ao registro npm.

## Limites conhecidos

- Rate limit em memória vale por instância; com mais de uma instância da API,
  migrar para armazenamento compartilhado.
- Sessão no armazenamento local do navegador: XSS futuro teria impacto alto,
  por isso CSP restritiva, validação estrita de tour e React sem HTML cru.
- Fotos de tour viajam em data URL no JSON; mover para storage de objetos
  antes de escalar o número de imóveis publicados.
