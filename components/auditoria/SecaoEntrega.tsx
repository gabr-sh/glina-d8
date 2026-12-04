'use client';

// Seção 5 · o que foi pedido × o que entregamos × o que fizemos além, com prova para cada linha
// (uma seção desta página, um arquivo ou um teste) e o placar medido em produção.

import { CabecalhoSecao } from './pecas';
import { virgula, type Placar } from './useAoVivo';

const REPO = 'https://github.com/gabr-sh/glina-d8';

type Status = 'ok' | 'parcial' | 'pendente';
type Linha = { pedido: string; entregue: string; prova: { texto: string; href: string }[]; status: Status };

const PEDIDO: { nivel: string; linhas: Linha[] }[] = [
  {
    nivel: 'O que é esperado',
    linhas: [
      {
        pedido: 'Login por e-mail ou passkey, sem frase de recuperação à vista',
        entregue: 'Entrar com rosto, digital ou PIN do aparelho (passkey). Nenhuma lista de palavras, nenhuma senha.',
        prova: [
          { texto: 'celular emulado', href: '#emulador' },
          { texto: 'lib/autenticacao.ts', href: `${REPO}/blob/main/lib/autenticacao.ts` },
        ],
        status: 'ok',
      },
      {
        pedido: 'Carteira criada em segundo plano',
        entregue: 'A passkey vira dona de uma conta inteligente que já tem endereço antes de existir na rede. A palavra “carteira” não aparece.',
        prova: [
          { texto: 'raio-x ao vivo', href: '#emulador' },
          { texto: 'docs/CUSTODIA-E-ACESSO.md', href: `${REPO}/blob/main/docs/CUSTODIA-E-ACESSO.md` },
        ],
        status: 'ok',
      },
      {
        pedido: 'Pix simulado confirmado por webhook: 1 Pix → 1 emissão',
        entregue: 'Webhook assinado (HMAC), idempotente pelo endToEndId, reivindicação atômica da emissão e barreira no contrato.',
        prova: [
          { texto: 'falha: webhook repetido', href: '#falhas' },
          { texto: 'docs/PIX-SIMULADO.md', href: `${REPO}/blob/main/docs/PIX-SIMULADO.md` },
        ],
        status: 'ok',
      },
      {
        pedido: 'Mensagem legível em português antes de qualquer assinatura',
        entregue: '“Eu autorizo a compra de …” e “Eu autorizo o resgate de … cotas”: o texto lido é exatamente o texto assinado, e o servidor confere.',
        prova: [
          { texto: 'falha: assinatura adulterada', href: '#falhas' },
          { texto: 'lib/servicos/resgates.ts', href: `${REPO}/blob/main/lib/servicos/resgates.ts` },
        ],
        status: 'ok',
      },
      {
        pedido: 'Recibo final e jornada cronometrada',
        entregue: 'Recibo com o que foi pago, quantas cotas e o link público da transação. Cronômetro no app e placar com mediana e p90.',
        prova: [
          { texto: 'placar abaixo', href: '#placar' },
          { texto: 'docs/MEDICAO-60S.md', href: `${REPO}/blob/main/docs/MEDICAO-60S.md` },
        ],
        status: 'ok',
      },
      {
        pedido: 'Testes dos casos de falha: não confirmado, rede indisponível, webhook repetido',
        entregue: 'Os três e mais nove: fora de ordem, forjado, valor divergente, vencido, queda após envio, rejeição, simultâneas, reinício do servidor, phishing.',
        prova: [
          { texto: 'Tente quebrar', href: '#falhas' },
          { texto: 'docs/TESTES-DE-FALHA.md', href: `${REPO}/blob/main/docs/TESTES-DE-FALHA.md` },
        ],
        status: 'ok',
      },
      {
        pedido: 'O caminho de volta: resgate assinado em português',
        entregue: 'A Lina interrompe, explica que a decisão é só do investidor, e a custódia confere o registro público em 6 verificações antes de pagar.',
        prova: [
          { texto: 'celular emulado → Minhas cotas', href: '#emulador' },
          { texto: 'tests/unit/resgate.test.ts', href: `${REPO}/blob/main/tests/unit/resgate.test.ts` },
        ],
        status: 'ok',
      },
      {
        pedido: 'Usuários fictícios, tempo medido e vídeo cronometrado',
        entregue: 'Cadastro e banco fictícios, estudo com pessoas reais da persona e vídeo de cada jornada.',
        prova: [{ texto: 'Testado com pessoas', href: '#pessoas' }],
        status: 'pendente',
      },
    ],
  },
  {
    nivel: 'Nível difícil',
    linhas: [
      {
        pedido: 'Conta inteligente com passkey',
        entregue: 'Coinbase Smart Account na Base Sepolia, com a passkey como dona e taxa de rede patrocinada (o investidor nunca paga “gás”).',
        prova: [{ texto: 'docs/ARQUITETURA.md', href: `${REPO}/blob/main/docs/ARQUITETURA.md` }],
        status: 'ok',
      },
      {
        pedido: 'Recuperação de acesso',
        entregue:
          'Segundo aparelho como outra dona da conta e recuperação por contrato (GlinaRecoveryController): 2 de 3 guardiões, espera de 72 h com as cotas bloqueadas, cancelamento e troca da chave perdida na mesma transação. Os guardiões não movem cotas. Testado no contrato e no app em rede simulada; falta publicar na Base Sepolia.',
        prova: [
          { texto: 'falha: perdi o celular', href: '#falhas' },
          { texto: 'docs/glina-recovery-settlement.md', href: `${REPO}/blob/main/docs/glina-recovery-settlement.md` },
        ],
        status: 'parcial',
      },
      {
        pedido: 'Liquidação atômica',
        entregue:
          'Aprovação de elegibilidade e emissão na mesma transação, só com as atestações de compliance e de pagamento. O Pix fica em saldo segregado até a emissão estar num bloco final; falha definitiva vira devolução rastreada ao Pix original. Testado no contrato e no servidor; falta publicar o v2 na Base Sepolia.',
        prova: [
          { texto: 'falha: liquidação atômica', href: '#falhas' },
          { texto: 'docs/glina-recovery-settlement.md', href: `${REPO}/blob/main/docs/glina-recovery-settlement.md` },
        ],
        status: 'parcial',
      },
    ],
  },
];

const ALEM: { titulo: string; texto: string }[] = [
  { titulo: 'Raio-x ao vivo', texto: 'Esta página: o avaliador vê cada peça da arquitetura acender enquanto usa o app.' },
  { titulo: 'Caos sob demanda', texto: 'Nove falhas que o avaliador liga e confere no sistema real, não em slide.' },
  { titulo: 'Custódia verificada', texto: 'O dinheiro do resgate só sai depois de conferir o registro público, com trilha de auditoria.' },
  { titulo: 'Linter anti-jargão', texto: 'O build falha se uma tela de compra ou resgate usar termo técnico.' },
  { titulo: 'Contra golpe', texto: 'A passkey está presa ao domínio: assinatura feita em site falso é recusada.' },
  { titulo: 'Intervenção pública', texto: 'A Glina não resgata por ninguém; só pode pausar o fundo, com motivo registrado na rede.' },
];

const SELO: Record<Status, { texto: string; cor: string }> = {
  ok: { texto: '✓ entregue', cor: 'text-[#A9C6A1]' },
  parcial: { texto: '◐ parcial', cor: 'text-[#D9B07A]' },
  pendente: { texto: '… em andamento', cor: 'text-[#D9B07A]' },
};

/** `numero` acompanha a navegação: vira "03" quando a seção Pessoas está escondida. */
export function SecaoEntrega({ placar, numero = '04' }: { placar: Placar | null; numero?: string }) {
  const todas = PEDIDO.flatMap((g) => g.linhas);
  const ok = todas.filter((l) => l.status === 'ok').length;

  return (
    <section id="entrega" className="pt-16">
      <CabecalhoSecao numero={numero} rotulo="Pedido × entregue" titulo={<>O que o desafio pediu, o que entregamos e onde conferir.</>}>
        {ok} de {todas.length} itens entregues por completo. Os parciais dizem exatamente o que falta.
      </CabecalhoSecao>

      <div className="space-y-6">
        {PEDIDO.map((g) => (
          <div key={g.nivel} className="cartao-palco">
            <div className="border-b border-white/10 px-5 py-3 text-[12px] font-semibold uppercase tracking-[0.14em] text-pessego-400">{g.nivel}</div>
            <table className="hidden w-full text-left text-[14px] md:table">
              <thead className="text-[11.5px] uppercase tracking-[0.12em] text-cacau-500">
                <tr>
                  <th className="w-[28%] px-5 py-2 font-medium">Pedido</th>
                  <th className="px-5 py-2 font-medium">Como entregamos</th>
                  <th className="w-[20%] px-5 py-2 font-medium">Conferir</th>
                  <th className="w-[110px] px-5 py-2 font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {g.linhas.map((l) => (
                  <tr key={l.pedido} className="border-t border-white/5 align-top">
                    <td className="px-5 py-3 font-semibold text-creme-50">{l.pedido}</td>
                    <td className="px-5 py-3 leading-snug text-creme-200">{l.entregue}</td>
                    <td className="px-5 py-3">
                      <div className="flex flex-col gap-1 text-[13px]">
                        {l.prova.map((p) => (
                          <a
                            key={p.href}
                            href={p.href}
                            target={p.href.startsWith('#') ? undefined : '_blank'}
                            rel="noreferrer"
                            className={`underline ${p.href.startsWith('#') ? 'text-pessego-300' : 'font-mono text-[12px] text-cacau-300'}`}
                          >
                            {p.texto}
                          </a>
                        ))}
                      </div>
                    </td>
                    <td className={`px-5 py-3 text-[13px] font-semibold ${SELO[l.status].cor}`}>{SELO[l.status].texto}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {/* No celular: um cartão por linha, sem rolagem lateral */}
            <ul className="divide-y divide-white/5 md:hidden">
              {g.linhas.map((l) => (
                <li key={l.pedido} className="px-4 py-4">
                  <div className="flex items-start justify-between gap-3">
                    <span className="text-[15px] font-semibold leading-snug text-creme-50">{l.pedido}</span>
                    <span className={`shrink-0 text-[12.5px] font-semibold ${SELO[l.status].cor}`}>{SELO[l.status].texto}</span>
                  </div>
                  <p className="mt-1.5 text-[14px] leading-snug text-creme-200">{l.entregue}</p>
                  <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[13px]">
                    {l.prova.map((p) => (
                      <a
                        key={p.href}
                        href={p.href}
                        target={p.href.startsWith('#') ? undefined : '_blank'}
                        rel="noreferrer"
                        className={`underline ${p.href.startsWith('#') ? 'text-pessego-300' : 'font-mono text-[12px] text-cacau-300'}`}
                      >
                        {p.texto}
                      </a>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <h3 className="mt-10 text-[13px] font-semibold uppercase tracking-[0.14em] text-cacau-300">Além do que foi pedido</h3>
      <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {ALEM.map((a) => (
          <div key={a.titulo} className="cartao-palco border-l-2 border-l-pessego-500 p-4">
            <div className="text-[15px] font-semibold text-creme-50">{a.titulo}</div>
            <div className="mt-1 text-[13.5px] leading-snug text-cacau-300">{a.texto}</div>
          </div>
        ))}
      </div>

      <div id="placar" className="scroll-mt-20 pt-12">
        <p className="l-editorial text-pessego-400">Placar geral · todas as sessões</p>
        <h3 className="mt-1 font-display text-[28px] font-medium tracking-[-0.02em] text-creme-50">Medido, não prometido</h3>
        <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
          <Numero rotulo="Jornadas concluídas" valor={placar?.jornadasConcluidas} />
          <Numero rotulo="Tempo mediano" valor={placar?.medianaSegundos != null ? `${virgula(placar.medianaSegundos)} s` : '—'} />
          <Numero rotulo="9 em cada 10 terminaram em até · p90" valor={placar?.p90Segundos != null ? `${virgula(placar.p90Segundos)} s` : '—'} />
          <Numero rotulo="Dentro de 60 s" valor={placar && placar.jornadasConcluidas ? `${Math.round((100 * placar.abaixoDe60) / placar.jornadasConcluidas)}%` : '—'} />
          <Numero rotulo="Webhooks repetidos bloqueados" valor={placar?.webhooksRepetidosBloqueados} />
          <Numero rotulo="Webhooks forjados recusados" valor={placar?.webhooksForjadosBloqueados} />
          <Numero rotulo="Emissões reconciliadas" valor={placar?.emissoesReconciliadas} />
          <Numero rotulo="Emissões duplicadas" valor={placar?.emissoesDuplicadas} destaque />
        </div>
        {placar?.bancoEfemero && <p className="mt-3 text-[12px] text-[#D9B07A]/80">Banco em memória neste ambiente: o placar zera quando o servidor reinicia.</p>}
      </div>
    </section>
  );
}

function Numero({ rotulo, valor, destaque }: { rotulo: string; valor: React.ReactNode; destaque?: boolean }) {
  return (
    <div className={`cartao-palco p-4 ${destaque ? 'ring-1 ring-[#7FA37A]/30' : ''}`}>
      <div className={`l-numero text-[34px] ${destaque ? 'text-[#A9C6A1]' : 'text-creme-50'}`}>{valor ?? '—'}</div>
      <div className="text-[13px] text-cacau-300">{rotulo}</div>
    </div>
  );
}
