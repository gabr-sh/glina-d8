// Recibo público, para guardar ou mostrar a alguém. O identificador do pedido é aleatório
// e não adivinhável; o recibo não mostra dados pessoais.
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { db } from '@/lib/db';
import { buscarPedido } from '@/lib/servicos/pedidos';
import { obterRede } from '@/lib/rede';
import { formatarCotas, formatarReais, formatarCambio, formatarDolares } from '@/lib/dinheiro';
import { MENSAGEM_ESTADO } from '@/lib/estados';
import { AvatarLina } from '@/components/Lina';
import { LogoGlina, Numero } from '@/components/linha';
import { CamadaTecnica, LinhaTecnica } from '@/components/CamadaTecnica';
import { CompartilharRecibo } from '@/components/CompartilharRecibo';
import { BotaoVoltar } from '@/components/BotaoVoltar';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Glina · Recibo', robots: { index: false } };

export default async function Recibo({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const banco = await db();
  const p = await buscarPedido(banco, id);
  if (!p) notFound();
  const rede = obterRede(banco);
  const concluido = p.estado === 'CONCLUIDO';
  const link = p.emissao_tx && concluido ? rede.linkTransacao(p.emissao_tx) : null;
  const inicio = p.inicio_jornada_cliente ?? p.criado_em;
  const duracao = p.concluido_em ? (new Date(p.concluido_em).getTime() - new Date(inicio).getTime()) / 1000 : null;
  const linha = (r: string, v: React.ReactNode) => (
    <div className="flex items-baseline justify-between gap-4 border-b border-cacau-300 py-3 last:border-0">
      <span className="l-rotulo text-[12.5px] text-tinta-suave">{r}</span>
      <span className="text-right font-numero text-[16.5px] tabular-nums">{v}</span>
    </div>
  );
  return (
    <div className="mx-auto min-h-dvh max-w-[520px] bg-creme-200">
      <div className="l-escuro grid grid-cols-[1fr_auto_1fr] items-center px-6 pb-4 pt-6">
        <BotaoVoltar className="justify-self-start py-2 text-creme-100" />
        <LogoGlina altura={26} cor="#C9A48A" />
        <AvatarLina pose={concluido ? 'comemorando' : 'prancheta'} className="justify-self-end" />
      </div>
      <div className="px-6 pb-10 pt-7">
        <h1 className="l-titulo text-[34px]">Recibo de investimento</h1>
        <p className={`mt-2 text-[16px] font-bold ${concluido ? 'text-sucesso' : 'text-alerta'}`}>{MENSAGEM_ESTADO[p.estado]}</p>
        <div className="mt-5 flex items-baseline gap-2">
          <Numero texto={`+${formatarCotas(Number(p.cotas_micro))}`} tamanho={56} />
          <span className="font-display text-[20px]">cotas</span>
        </div>
        <div className="mt-5 border-t-[1.5px] border-tinta">
          {linha('Pedido', p.codigo)}
          {linha('Valor pago via Pix', formatarReais(p.valor_centavos))}
          {linha('Cotas', formatarCotas(Number(p.cotas_micro)))}
          {linha('Fundo', 'Fundo Global Glina (demonstração)')}
          {linha('Câmbio usado', `R$ ${formatarCambio(p.parametros.cambioMilesimos)}`)}
          {linha('Valor da cota', formatarDolares(p.parametros.valorCotaCentavosUsd))}
          {linha('Registrado em', p.concluido_em ? new Date(p.concluido_em).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' }) : '—')}
          {duracao != null && linha('Tempo da jornada', `${duracao.toFixed(1).replace('.', ',')} s`)}
        </div>
        <section id="registro" className="mt-7 border-[1.5px] border-tinta p-4">
          <h2 className="l-rotulo">Onde conferir</h2>
          <p className="mt-2 text-[16px] leading-snug">
            Estas cotas estão num <b>registro público</b>: qualquer pessoa pode conferir que elas existem e estão no seu nome, e ninguém consegue
            apagar ou alterar o registro depois.
          </p>
          {link ? (
            <>
              <a href={link} target="_blank" rel="noreferrer" className="botao-principal mt-4 text-[17px]">
                Conferir no registro público
              </a>
              <p className="mt-2 text-[13.5px] text-tinta-suave">
                {p.rede === 'base-sepolia'
                  ? 'Abre uma página técnica, em inglês, mantida por outra empresa.'
                  : 'Abre a página técnica do registro. Nesta demonstração, ele está numa rede simulada.'}
              </p>
            </>
          ) : (
            <p className="mt-2 text-[15px] text-tinta-suave">O registro aparece aqui assim que as cotas forem registradas.</p>
          )}
        </section>
        <div className="mt-5">
          <CompartilharRecibo codigo={p.codigo} />
        </div>
        <div className="mt-5">
          <CamadaTecnica>
            <LinhaTecnica rotulo="Rede">{p.rede === 'base-sepolia' ? 'Base Sepolia (rede de teste, chainId 84532)' : 'Rede simulada (espelho do contrato)'}</LinhaTecnica>
            <LinhaTecnica rotulo="Transação de emissão">{p.emissao_tx ?? '—'}</LinhaTecnica>
            <LinhaTecnica rotulo="Cotas (6 casas, como no contrato)">{formatarCotas(Number(p.cotas_micro), 6)}</LinhaTecnica>
            <LinhaTecnica rotulo="pagamentoId (keccak256 do txid)">{p.pagamento_id_rede ?? '—'}</LinhaTecnica>
            <LinhaTecnica rotulo="Identificador do Pix (endToEndId)">{p.end_to_end_id ?? '—'}</LinhaTecnica>
            <LinhaTecnica rotulo="txid da cobrança">{p.txid ?? '—'}</LinhaTecnica>
          </CamadaTecnica>
        </div>
        <p className="mt-6 text-center text-[12px] text-cacau-500">
          Demonstração do Hacklab Glina 2026. Valores, pagamentos e cotas fictícios, sem valor financeiro.
        </p>
      </div>
    </div>
  );
}
