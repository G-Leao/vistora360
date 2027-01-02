/**
 * Páginas públicas de privacidade e termos.
 *
 * O texto descreve só o que o produto faz hoje: checkout em modo
 * demonstração sem cobrança, métricas anônimas sem cookie de rastreio e
 * retenção aplicada pela API. Identificação completa do fornecedor e canal
 * formal de atendimento precisam ser publicados antes da cobrança real.
 */
export default function Legal({ page }: { page: 'privacidade' | 'termos' }) {
  return (
    <div className="public-page">
      <main className="public-main">
        <section className="public-card">
          {page === 'privacidade' ? <Privacy /> : <Terms />}
          <p>
            <a href="/">Voltar ao Vistora360</a> ·{' '}
            <a href={page === 'privacidade' ? '/termos' : '/privacidade'}>
              {page === 'privacidade' ? 'Termos de uso' : 'Política de privacidade'}
            </a>
          </p>
        </section>
      </main>
    </div>
  );
}

function Privacy() {
  return (
    <>
      <h1>Política de privacidade</h1>
      <p>Última atualização: 1º de janeiro de 2027.</p>

      <h2>Quem trata os dados</h2>
      <p>
        O Vistora360 é a plataforma de visitas virtuais 360°. A imobiliária que publica o tour é
        quem recebe e usa os contatos enviados pelo formulário de interesse, para responder sobre
        aquele imóvel. A identificação completa do fornecedor da plataforma e o canal formal de
        privacidade serão publicados nesta página antes do início de qualquer cobrança real.
      </p>

      <h2>Dados da conta da imobiliária</h2>
      <p>
        Nome da imobiliária, nome e e-mail de quem cadastra, senha guardada apenas como hash
        (bcrypt), contato público escolhido pela imobiliária e os imóveis e tours cadastrados.
        Finalidade: operar o painel, publicar tours e aplicar o limite do plano. Base legal:
        execução do contrato e procedimentos preliminares a pedido do titular.
      </p>

      <h2>Dados de quem visita o tour público</h2>
      <p>
        A visita registra evento anônimo: identificador aleatório válido só na aba do navegador,
        cômodo visto, origem do clique (por exemplo, o parâmetro utm_source do anúncio), clique no
        WhatsApp e tempo de permanência. Não guardamos IP, não usamos cookie de rastreio nem
        publicidade de terceiros. Finalidade: mostrar à imobiliária quantas visitas o anúncio
        gerou. Base legal: legítimo interesse em medição agregada, com minimização.
      </p>

      <h2>Formulário de interesse (lead)</h2>
      <p>
        Nome e telefone são obrigatórios; e-mail e mensagem são opcionais. O envio só acontece com
        a autorização expressa de contato marcada no formulário, e guardamos data e versão do texto
        aceito. Finalidade: a imobiliária entrar em contato sobre o imóvel visitado. Base legal:
        consentimento, que pode ser revogado pedindo a exclusão do contato à imobiliária ou pelo
        canal desta página quando publicado.
      </p>

      <h2>Armazenamento no navegador</h2>
      <p>
        Sem cookie: tours do modo local e a sessão do painel ficam no armazenamento local do
        aparelho, e o identificador anônimo de visita fica só na aba. Fontes do Google Fonts são
        carregadas pela página, o que expõe o IP do visitante ao Google apenas para entregar a
        fonte.
      </p>

      <h2>Operadores e compartilhamento</h2>
      <p>
        Hospedagem do site e da API, banco de dados PostgreSQL e, quando a cobrança real for
        ativada, o Mercado Pago como processador de pagamento (dados de cartão são tratados pelo
        Mercado Pago, nunca pelo Vistora360). WhatsApp e e-mail são canais escolhidos pelo
        visitante ao tocar nos botões de contato. Não vendemos dados pessoais.
      </p>

      <h2>Retenção e exclusão</h2>
      <p>
        Eventos anônimos de visita são apagados após 180 dias e leads após 24 meses, de forma
        automática. A imobiliária pode excluir um lead, um imóvel ou a conta inteira no painel, com
        confirmação por senha; a exclusão da conta apaga usuários, imóveis, leads e métricas.
        Registros exigidos por obrigação legal ou fiscal, quando existirem, seguem o prazo da lei.
      </p>

      <h2>Direitos do titular</h2>
      <p>
        Acesso, correção, portabilidade, anonimização, bloqueio e eliminação de dados
        desnecessários, informação sobre compartilhamento e revogação do consentimento, nos termos
        da LGPD. A conta da imobiliária exporta os próprios dados em JSON no painel. Quem enviou o
        formulário pode pedir a exclusão do contato à imobiliária que publicou o tour.
      </p>

      <h2>Segurança</h2>
      <p>
        Senhas com hash bcrypt, sessão com token assinado e expiração, isolamento de dados por
        imobiliária, limite de tentativas em login e formulários, validação de entrada e transporte
        HTTPS no ambiente publicado. Nenhum sistema é invulnerável: incidente com risco relevante
        será comunicado aos afetados e à ANPD conforme a LGPD.
      </p>
    </>
  );
}

function Terms() {
  return (
    <>
      <h1>Termos de uso</h1>
      <p>Última atualização: 1º de janeiro de 2027.</p>

      <h2>O serviço</h2>
      <p>
        O Vistora360 permite montar visitas virtuais 360° a partir da planta baixa, publicar o tour
        por link e receber métricas de visita e contatos de interessados. A imobiliária é
        responsável pelo conteúdo que publica (fotos, descrições e contatos) e por ter direito de
        uso das imagens dos imóveis.
      </p>

      <h2>Planos, preços e teste</h2>
      <p>
        Essencial: R$ 49,90/mês, até 5 imóveis publicados. Profissional: R$ 119,90/mês, até 20
        imóveis publicados. Imobiliária: R$ 249,90/mês, sem limite de imóveis publicados. Conta
        nova tem 14 dias de teste no plano Essencial, sem cartão. Rascunho não consome limite.
        Preços podem mudar com aviso prévio, valendo a partir do ciclo seguinte.
      </p>

      <h2>Cobrança</h2>
      <p>
        Enquanto o Mercado Pago não estiver conectado com a chave real do fornecedor, o checkout
        roda em modo demonstração: nenhuma cobrança é feita e o plano da conta não muda. Com a
        cobrança ativa, a assinatura é mensal recorrente no Mercado Pago, no valor do plano
        escolhido, e o plano só muda após a confirmação do pagamento pelo provedor.
      </p>

      <h2>Cancelamento e reembolso</h2>
      <p>
        O cancelamento pode ser pedido a qualquer momento no painel, sem multa: a recorrência é
        cancelada no provedor e o plano vale até o fim do período já pago. Na contratação à
        distância, vale o direito de arrependimento de 7 dias do Código de Defesa do Consumidor,
        com devolução integral do valor pago nesse prazo. Cobrança indevida é estornada pelo mesmo
        meio de pagamento. Antes da cobrança real, o canal formal de atendimento e a identificação
        completa do fornecedor serão publicados nesta página.
      </p>

      <h2>Uso aceitável</h2>
      <p>
        É proibido publicar conteúdo ilegal ou de terceiros sem autorização, tentar acessar dados
        de outra imobiliária, burlar limites de plano ou de tentativas, e usar os contatos de
        interessados para finalidade diferente do atendimento sobre o imóvel. Conta que violar
        estes termos pode ser suspensa.
      </p>

      <h2>Disponibilidade e responsabilidade</h2>
      <p>
        O serviço é oferecido em evolução contínua, sem garantia de disponibilidade ininterrupta.
        A imobiliária deve manter cópia dos tours exportados. Na forma da lei, a responsabilidade
        do fornecedor limita-se aos valores pagos pela assinatura no período do dano, sem excluir
        direitos do consumidor que não podem ser afastados.
      </p>

      <h2>Privacidade</h2>
      <p>
        O tratamento de dados pessoais segue a <a href="/privacidade">política de privacidade</a>.
      </p>
    </>
  );
}
