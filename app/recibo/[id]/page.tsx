// Recibo público, para guardar ou mostrar a alguém. O identificador do pedido é aleatório
// e não adivinhável; o recibo não mostra dados pessoais.
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { db } from '@/lib/db';
import { buscarPedido } from '@/lib/servicos/pedidos';
import { obterRede } from '@/lib/rede';
import { formatarCotas, formatarReais, formatarCambio, formatarDolares } from '@/lib/dinheiro';
import { MENSAGEM_ESTADO } from '@/lib/estados';
import { Lina } from '@/components/Lina';
import { CamadaTecnica, LinhaTecnica } from '@/components/CamadaTecnica';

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
    <div className="flex justify-between gap-4 border-b border-creme-200 py-2.5 text-[16px] last:border-0">
      <span className="text-tinta-suave">{r}</span>
      <span className="text-right font-medium tabular-nums">{v}</span>
    </div>
  );
  return (
    <div className="mx-auto min-h-dvh max-w-[520px] px-5 py-8">
      <div className="rounded-3xl bg-creme-50 p-6 shadow-sm ring-1 ring-creme-300">
        <div className="flex items-center justify-between">
          <span className="font-display text-[22px] font-extrabold">
            glina<span className="text-pessego-500">.</span>
          </span>
          <Lina pose={concluido ? 'comemorando' : 'prancheta'} tamanho={56} />
        </div>
        <h1 className="mt-3 font-display text-[24px] font-extrabold">Recibo de investimento</h1>
        <p className={`mt-1 text-[16px] font-semibold ${concluido ? 'text-sucesso' : 'text-alerta'}`}>{MENSAGEM_ESTADO[p.estado]}</p>
        <div className="mt-4">
          {linha('Pedido', p.codigo)}
          {linha('Valor pago via Pix', formatarReais(p.valor_centavos))}
          {linha('Cotas', formatarCotas(Number(p.cotas_micro), 6))}
          {linha('Fundo', 'Fundo Global Glina (demonstração)')}
          {linha('Câmbio usado', `R$ ${formatarCambio(p.parametros.cambioMilesimos)}`)}
          {linha('Valor da cota', formatarDolares(p.parametros.valorCotaCentavosUsd))}
          {linha('Identificador do Pix', <span className="font-mono text-[12px]">{p.end_to_end_id ?? '—'}</span>)}
          {linha('Registrado em', p.concluido_em ? new Date(p.concluido_em).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' }) : '—')}
          {duracao != null && linha('Tempo da jornada', `${duracao.toFixed(1).replace('.', ',')} s`)}
        </div>
        {link && (
          <a href={link} target="_blank" rel="noreferrer" className="botao-principal mt-5 text-[17px]">
            Conferir no registro público
          </a>
        )}
        <div className="mt-4">
          <CamadaTecnica>
            <LinhaTecnica rotulo="Rede">{p.rede === 'base-sepolia' ? 'Base Sepolia (rede de teste, chainId 84532)' : 'Rede simulada (espelho do contrato)'}</LinhaTecnica>
            <LinhaTecnica rotulo="Transação de emissão">{p.emissao_tx ?? '—'}</LinhaTecnica>
            <LinhaTecnica rotulo="pagamentoId (keccak256 do txid)">{p.pagamento_id_rede ?? '—'}</LinhaTecnica>
            <LinhaTecnica rotulo="txid da cobrança">{p.txid ?? '—'}</LinhaTecnica>
          </CamadaTecnica>
        </div>
        <p className="mt-5 text-center text-[12px] text-cacau-500">
          Demonstração do Hacklab Glina 2026. Valores, pagamentos e cotas fictícios, sem valor financeiro.
        </p>
      </div>
    </div>
  );
}
