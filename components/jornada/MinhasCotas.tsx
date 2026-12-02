'use client';

// Minhas cotas + resgate. Aqui a fricção é intencional: a Lina interrompe, explica o que está
// sendo autorizado, e a decisão é do investidor — assinada com a biometria dele.

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import type { Hex, Address } from 'viem';
import { Lina, FalaDaLina } from '@/components/Lina';
import { CamadaTecnica, LinhaTecnica } from '@/components/CamadaTecnica';
import { Moldura, Titulo, Aviso, Linha, Carregando, Passo } from './pecas';
import { assinar, lerAcesso, postar, ErroApi, type AcessoLocal } from '@/lib/cliente/acesso';
import { formatarReais, MICRO } from '@/lib/dinheiro';

type Posicao = {
  cotasMicro: number;
  cotas: string;
  valorEstimado: string;
  liberadoEm: string | null;
  carenciaSegundos: number;
  tipoAcesso: 'passkey' | 'local';
  compras: { id: string; codigo: string; valor: string; cotas: string; em: string }[];
  resgates: { id: string; codigo: string; estado: string; cotas: string; valor: string; em: string }[];
};

type ResgateIniciado = {
  id: string;
  codigo: string;
  texto: string;
  cotas: string;
  valorEstimado: string;
  desafio: { id: string; desafio: Hex };
  operacao: { contrato: Address; resgateId: Hex; quantidade: string } | null;
};

type VisaoResgate = {
  id: string;
  codigo: string;
  estado: string;
  valorEstimadoCentavos: number;
  detalhes: { transacao: string | null; linkTransacao: string | null; auditoria: { verificacao: string; aprovado: boolean; detalhe: string }[] };
};

const VERIFICACOES: Record<string, string> = {
  registro_publico_encontrado: 'Seu pedido está no registro público',
  assinado_pelo_cotista_certo: 'Foi você quem autorizou',
  cotista_elegivel: 'Seu cadastro está em dia',
  quantidade_confere: 'A quantidade de cotas confere',
  valor_da_cota_vigente: 'O valor da cota é o de hoje',
  ordem_de_pagamento_unica: 'Pagamento liberado uma única vez',
};

type Etapa = 'posicao' | 'lina' | 'quantidade' | 'autorizar' | 'acompanhando';

export function MinhasCotas() {
  const sessao = useSearchParams().get('s');
  const [pos, setPos] = useState<Posicao | null>(null);
  const [semSessao, setSemSessao] = useState(false);
  const [etapa, setEtapa] = useState<Etapa>('posicao');
  const [fracao, setFracao] = useState<1 | 0.5>(1);
  const [resgate, setResgate] = useState<ResgateIniciado | null>(null);
  const [visao, setVisao] = useState<VisaoResgate | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [agora, setAgora] = useState(() => Date.now());

  const carregar = useCallback(async () => {
    const r = await fetch('/api/posicao', { cache: 'no-store' });
    if (r.status === 401) return setSemSessao(true);
    setPos(await r.json());
  }, []);

  useEffect(() => {
     
    carregar();
    const t = setInterval(() => setAgora(Date.now()), 1000);
    return () => clearInterval(t);
  }, [carregar]);

  const faltaMs = pos?.liberadoEm ? new Date(pos.liberadoEm).getTime() - agora : 0;

  async function iniciar() {
    if (!pos) return;
    setErro(null);
    setOcupado(true);
    try {
      const cotasMicro = fracao === 1 ? pos.cotasMicro : Math.floor(pos.cotasMicro / 2);
      const r = await postar<ResgateIniciado>('/api/resgates', { cotasMicro, sessao });
      setResgate(r);
      setEtapa('autorizar');
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  async function acessoParaRede(): Promise<AcessoLocal | null> {
    const local = lerAcesso();
    if (local) return local;
    const s = (await (await fetch('/api/sessao')).json()) as { usuario: { tipo: string; credencialId: string; chavePublica: Hex } | null };
    if (s.usuario?.tipo === 'passkey') return { tipo: 'passkey', credencialId: s.usuario.credencialId, chavePublica: s.usuario.chavePublica };
    return null;
  }

  async function autorizar() {
    if (!resgate) return;
    setErro(null);
    setOcupado(true);
    try {
      if (resgate.operacao) {
        const acesso = await acessoParaRede();
        if (!acesso) throw new Error('O acesso deste navegador não está mais disponível.');
        const { enviarResgateNaRede } = await import('@/lib/cliente/resgate-na-rede');
        const txHash = await enviarResgateNaRede(acesso, resgate.operacao);
        await postar(`/api/resgates/${resgate.id}/autorizar`, { txHash });
      } else {
        const assinatura = await assinar(resgate.desafio.desafio);
        await postar(`/api/resgates/${resgate.id}/autorizar`, { desafioId: resgate.desafio.id, assinatura });
      }
      setEtapa('acompanhando');
    } catch (e) {
      setErro(e instanceof ErroApi ? e.message : 'A autorização não foi concluída. Nada saiu do seu nome. Toque de novo quando quiser.');
    } finally {
      setOcupado(false);
    }
  }

  useEffect(() => {
    if (etapa !== 'acompanhando' || !resgate) return;
    const t = setInterval(async () => {
      const r = await fetch(`/api/resgates/${resgate.id}`, { cache: 'no-store' });
      if (r.ok) setVisao(await r.json());
    }, 900);
    return () => clearInterval(t);
  }, [etapa, resgate]);

  if (semSessao) {
    return (
      <Moldura>
        <FalaDaLina pose="pensando">Para ver suas cotas, entre primeiro.</FalaDaLina>
        <Link href="/app" className="botao-principal mt-6">
          Entrar
        </Link>
      </Moldura>
    );
  }
  if (!pos) {
    return (
      <Moldura>
        <div className="flex flex-1 items-center justify-center">
          <Lina pose="prancheta" tamanho={110} className="pulso" />
        </div>
      </Moldura>
    );
  }

  if (etapa === 'lina') {
    return (
      <Moldura voltar={() => setEtapa('posicao')}>
        <div className="surgir flex flex-1 flex-col" data-testid="lina-explica">
          <div className="flex justify-center">
            <Lina pose="explicando" tamanho={130} />
          </div>
          <Titulo>Antes de continuar, deixa eu te explicar uma coisa.</Titulo>
          <ol className="space-y-4 text-[17px] leading-snug">
            <li className="flex gap-3">
              <span className="font-display text-[22px] font-extrabold text-pessego-500">1</span>
              <span>
                <b>Esta decisão é só sua.</b> Ninguém — nem a Glina — consegue resgatar suas cotas por você.
              </span>
            </li>
            <li className="flex gap-3">
              <span className="font-display text-[22px] font-extrabold text-pessego-500">2</span>
              <span>
                Ao confirmar, as cotas <b>deixam de ser suas</b> e fica um registro público do seu pedido, que qualquer pessoa pode conferir.
              </span>
            </li>
            <li className="flex gap-3">
              <span className="font-display text-[22px] font-extrabold text-pessego-500">3</span>
              <span>
                O banco que guarda o dinheiro <b>confere esse registro</b> antes de mandar o Pix de volta para você.
              </span>
            </li>
          </ol>
          <div className="mt-auto space-y-3 pt-6">
            <button className="botao-principal" onClick={() => setEtapa('quantidade')} data-testid="entendi">
              Entendi, quero continuar
            </button>
            <button className="botao-secundario" onClick={() => setEtapa('posicao')}>
              Agora não
            </button>
          </div>
        </div>
      </Moldura>
    );
  }

  if (etapa === 'quantidade') {
    const cotasMicro = fracao === 1 ? pos.cotasMicro : Math.floor(pos.cotasMicro / 2);
    return (
      <Moldura voltar={() => setEtapa('lina')}>
        <div className="surgir flex flex-1 flex-col">
          <Titulo sub={`Você tem ${pos.cotas} cotas.`}>Quanto você quer resgatar?</Titulo>
          <div className="grid grid-cols-2 gap-3">
            {([1, 0.5] as const).map((f) => (
              <button
                key={f}
                onClick={() => setFracao(f)}
                className={`rounded-2xl px-4 py-5 text-left ring-1 ${fracao === f ? 'bg-tinta text-creme-50 ring-tinta' : 'bg-creme-50 ring-creme-300'}`}
              >
                <div className="text-[15px] opacity-80">{f === 1 ? 'Tudo' : 'Metade'}</div>
                <div className="font-display text-[24px] font-bold">
                  {((f === 1 ? pos.cotasMicro : Math.floor(pos.cotasMicro / 2)) / MICRO).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}
                </div>
              </button>
            ))}
          </div>
          {erro && (
            <div className="mt-4">
              <Aviso tom="erro">{erro}</Aviso>
            </div>
          )}
          <div className="mt-auto pt-6">
            <button className="botao-principal" onClick={iniciar} disabled={ocupado || cotasMicro <= 0} data-testid="continuar-resgate">
              {ocupado ? <Carregando texto="Preparando…" /> : 'Continuar'}
            </button>
          </div>
        </div>
      </Moldura>
    );
  }

  if (etapa === 'autorizar' && resgate) {
    return (
      <Moldura voltar={() => setEtapa('quantidade')}>
        <div className="surgir flex flex-1 flex-col">
          <Titulo sub={`Valor estimado: ${resgate.valorEstimado}`}>Confirme o resgate</Titulo>
          <section className="rounded-2xl border-2 border-pessego-400 bg-creme-50 p-4">
            <h2 className="mb-2 text-[14px] font-bold uppercase tracking-wide text-pessego-700">O que você está autorizando</h2>
            <p className="text-[17px] leading-snug" data-testid="texto-resgate">
              {resgate.texto}
            </p>
          </section>
          {erro && (
            <div className="mt-4">
              <Aviso tom="erro">{erro}</Aviso>
            </div>
          )}
          <div className="mt-auto pt-6">
            <button className="botao-principal" onClick={autorizar} disabled={ocupado} data-testid="autorizar-resgate">
              {ocupado ? <Carregando texto="Aguardando sua confirmação…" /> : 'Autorizar com rosto ou digital'}
            </button>
            <p className="mt-2 text-center text-[13px] text-cacau-500">A taxa da rede é por nossa conta.</p>
          </div>
        </div>
      </Moldura>
    );
  }

  if (etapa === 'acompanhando' && resgate) {
    const feitas = new Map((visao?.detalhes.auditoria ?? []).map((a) => [a.verificacao, a.aprovado]));
    const pago = visao?.estado === 'PAGO';
    const recusado = visao?.estado === 'RECUSADO';
    return (
      <Moldura>
        <div className="surgir flex flex-1 flex-col" data-testid="resgate-acompanhando">
          {pago ? (
            <div className="flex items-center gap-3">
              <Lina pose="comemorando" tamanho={84} />
              <div>
                <div className="text-[15px] font-semibold text-sucesso">Resgate concluído</div>
                <h1 className="font-display text-[24px] font-extrabold leading-tight">
                  Pix de {formatarReais(visao!.valorEstimadoCentavos)} a caminho
                </h1>
              </div>
            </div>
          ) : (
            <Titulo sub="O banco que guarda o dinheiro confere cada ponto antes de pagar.">Conferindo seu pedido…</Titulo>
          )}
          <ol className="mt-4 rounded-2xl bg-creme-50 px-4 py-2 ring-1 ring-creme-300">
            {Object.entries(VERIFICACOES).map(([chave, rotulo]) => (
              <Passo key={chave} estado={feitas.get(chave) ? 'feito' : feitas.has(chave) ? 'depois' : 'agora'}>
                {rotulo}
              </Passo>
            ))}
          </ol>
          {recusado && (
            <div className="mt-4">
              <Aviso tom="erro">A conferência encontrou um problema e o pagamento não foi liberado. Nossa equipe foi avisada.</Aviso>
            </div>
          )}
          {visao && (
            <div className="mt-4">
              <CamadaTecnica titulo="Trilha de auditoria da custódia">
                {visao.detalhes.auditoria.map((a, i) => (
                  <LinhaTecnica key={i} rotulo={`${a.aprovado ? '✓' : '✗'} ${a.verificacao}`}>
                    {a.detalhe}
                  </LinhaTecnica>
                ))}
                {visao.detalhes.linkTransacao && (
                  <LinhaTecnica rotulo="Registro do pedido">
                    <a className="underline" href={visao.detalhes.linkTransacao} target="_blank" rel="noreferrer">
                      {visao.detalhes.transacao}
                    </a>
                  </LinhaTecnica>
                )}
              </CamadaTecnica>
            </div>
          )}
          <div className="mt-auto pt-6">
            <button
              className="botao-principal"
              onClick={() => {
                setEtapa('posicao');
                setResgate(null);
                setVisao(null);
                carregar();
              }}
            >
              Voltar para minhas cotas
            </button>
          </div>
        </div>
      </Moldura>
    );
  }

  // posição
  return (
    <Moldura>
      <div className="surgir flex flex-1 flex-col" data-testid="minhas-cotas">
        <Titulo>Minhas cotas</Titulo>
        <div className="rounded-3xl bg-tinta px-5 py-5 text-creme-50">
          <div className="text-[14px] text-pessego-300">Fundo Global Glina (demonstração)</div>
          <div className="mt-1 font-display text-[40px] font-extrabold tabular-nums">{pos.cotas}</div>
          <div className="text-[16px] text-creme-200">cotas · cerca de {pos.valorEstimado}</div>
          <div className="mt-3 text-[13px] text-creme-300">Registradas em seu nome. Só você pode resgatar.</div>
        </div>

        {pos.cotasMicro > 0 && faltaMs > 0 && (
          <div className="mt-4" data-testid="carencia">
            <Aviso>
              Resgate disponível em <b className="tabular-nums">{formatarTempo(faltaMs)}</b>. No produto real, o prazo de carência é de 30 dias; nesta
              demonstração, {Math.round(pos.carenciaSegundos / 60)} minutos.
            </Aviso>
          </div>
        )}

        <div className="mt-4 rounded-2xl bg-creme-50 p-4 ring-1 ring-creme-300">
          <h2 className="mb-1 text-[16px] font-bold">Quem pode mexer nas minhas cotas?</h2>
          <p className="text-[15px] leading-snug text-tinta-suave">
            Só você, com o seu rosto ou digital. A Glina não consegue mover suas cotas. Ela só pode pausar o fundo se um órgão regulador mandar — e
            isso fica registrado publicamente.
          </p>
          <Link href="/app/acesso" className="mt-2 inline-block text-[15px] font-semibold text-pessego-700 underline">
            E se eu perder o celular?
          </Link>
        </div>

        {pos.compras.length > 0 && (
          <div className="mt-4">
            <h2 className="mb-1 text-[15px] font-bold text-tinta-suave">Compras</h2>
            <div className="rounded-2xl bg-creme-50 px-4 py-1 ring-1 ring-creme-300">
              {pos.compras.map((c) => (
                <Link key={c.id} href={`/recibo/${c.id}`} className="block">
                  <Linha rotulo={`${c.codigo} · ${new Date(c.em).toLocaleDateString('pt-BR')}`} valor={`${c.cotas} cotas`} />
                </Link>
              ))}
            </div>
          </div>
        )}
        {pos.resgates.length > 0 && (
          <div className="mt-4">
            <h2 className="mb-1 text-[15px] font-bold text-tinta-suave">Resgates</h2>
            <div className="rounded-2xl bg-creme-50 px-4 py-1 ring-1 ring-creme-300">
              {pos.resgates.map((r) => (
                <Linha key={r.id} rotulo={`${r.codigo} · ${r.estado === 'PAGO' ? 'pago' : r.estado === 'RECUSADO' ? 'recusado' : 'em andamento'}`} valor={r.valor} />
              ))}
            </div>
          </div>
        )}

        <div className="mt-auto space-y-3 pt-6">
          <button
            className="botao-principal"
            disabled={pos.cotasMicro <= 0 || faltaMs > 0}
            onClick={() => setEtapa('lina')}
            data-testid="resgatar"
          >
            Resgatar
          </button>
          <Link href={`/app${sessao ? `?s=${sessao}` : ''}`} className="botao-secundario">
            Investir mais
          </Link>
        </div>
      </div>
    </Moldura>
  );
}

function formatarTempo(ms: number) {
  const s = Math.ceil(ms / 1000);
  const m = Math.floor(s / 60);
  return m > 0 ? `${m} min ${String(s % 60).padStart(2, '0')} s` : `${s} s`;
}
