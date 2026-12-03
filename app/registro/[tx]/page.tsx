// "Explorador" da rede simulada: mostra o registro público de uma emissão ou resgate,
// com os mesmos campos dos eventos do contrato CotaGlina. Na rede real, o link vai para o Basescan.
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { db } from '@/lib/db';
import { formatarCotas, formatarDolares } from '@/lib/dinheiro';
import { BotaoVoltar } from '@/components/BotaoVoltar';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Registro público (rede simulada)', robots: { index: false } };

export default async function Registro({ params }: { params: Promise<{ tx: string }> }) {
  const { tx } = await params;
  const banco = await db();
  const emissao = (
    await banco.query<{ pagamento_id: string; para: string; quantidade: string; valor_cota_centavos: number; bloco: string; criado_em: Date }>(
      'SELECT pagamento_id, para, quantidade::text, valor_cota_centavos, bloco::text, criado_em FROM rede_simulada_emissoes WHERE tx_hash = $1',
      [tx],
    )
  )[0];
  const resgate = emissao
    ? null
    : (
        await banco.query<{ resgate_id: string; cotista: string; quantidade: string; valor_cota_centavos: number; bloco: string; criado_em: Date }>(
          'SELECT resgate_id, cotista, quantidade::text, valor_cota_centavos, bloco::text, criado_em FROM rede_simulada_resgates WHERE tx_hash = $1',
          [tx],
        )
      )[0];
  if (!emissao && !resgate) notFound();
  const campos: [string, string][] = emissao
    ? [
        ['Evento', 'CotasEmitidas(pagamentoId, para, quantidade, valorCotaCentavos)'],
        ['pagamentoId', emissao.pagamento_id],
        ['para', emissao.para],
        ['quantidade', `${formatarCotas(Number(emissao.quantidade))} cotas · ${formatarCotas(Number(emissao.quantidade), 6)} no contrato (${emissao.quantidade} em micro-cotas)`],
        ['valorCotaCentavos', `${emissao.valor_cota_centavos} (${formatarDolares(emissao.valor_cota_centavos)})`],
        ['bloco (simulado)', emissao.bloco],
        ['horário', new Date(emissao.criado_em).toISOString()],
      ]
    : [
        ['Evento', 'ResgateSolicitado(resgateId, cotista, quantidade, valorCotaCentavos, momento)'],
        ['resgateId', resgate!.resgate_id],
        ['cotista', resgate!.cotista],
        ['quantidade', `${formatarCotas(Number(resgate!.quantidade))} cotas · ${formatarCotas(Number(resgate!.quantidade), 6)} no contrato (${resgate!.quantidade} em micro-cotas)`],
        ['valorCotaCentavos', String(resgate!.valor_cota_centavos)],
        ['bloco (simulado)', resgate!.bloco],
        ['horário', new Date(resgate!.criado_em).toISOString()],
      ];
  return (
    <div className="palco min-h-dvh px-5 py-10">
      <div className="mx-auto max-w-[760px]">
        <BotaoVoltar destino="/app/cotas" className="mb-6 block py-2 text-creme-100" />
        <p className="l-editorial text-pessego-300">Registro público · rede simulada</p>
        <h1 className="mt-2 break-all font-mono text-[18px] text-creme-50">{tx}</h1>
        <p className="mt-2 text-[14px] text-cacau-300">
          Esta demonstração está rodando no modo de rede simulada, que espelha as regras do contrato CotaGlina. Com as chaves configuradas, o mesmo
          registro vai para a Base Sepolia e o link abre no Basescan.
        </p>
        <dl className="cartao-palco mt-6 divide-y divide-white/10 px-5">
          {campos.map(([k, v]) => (
            <div key={k} className="grid gap-1 py-3 sm:grid-cols-[180px_1fr]">
              <dt className="text-[13px] text-cacau-300">{k}</dt>
              <dd className="break-all font-mono text-[13px] text-creme-100">{v}</dd>
            </div>
          ))}
          <div className="grid gap-1 py-3 sm:grid-cols-[180px_1fr]">
            <dt className="text-[13px] text-cacau-300">status</dt>
            <dd className="font-mono text-[13px] text-[#A9C6A1]">sucesso</dd>
          </div>
        </dl>
      </div>
    </div>
  );
}
