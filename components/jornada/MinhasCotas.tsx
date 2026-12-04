'use client';

// Minhas cotas + resgate. Aqui a fricção é intencional: a Lina interrompe, explica o que está
// sendo autorizado, e a decisão é do investidor — assinada com a biometria dele.

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import type { Hex, Address } from 'viem';
import { Lina, AvatarLina, FalaDaLina } from '@/components/Lina';
import { CamadaTecnica, LinhaTecnica } from '@/components/CamadaTecnica';
import { BarrasCotas, Numero } from '@/components/linha';
import { Moldura, Titulo, Aviso, Linha, Carregando, Passo, RodapeDemo } from './pecas';
import { avisarPalco } from '@/lib/avisarPalco';
import { transicionar, type Direcao } from './transicao';
import { assinar, lerAcesso, postar, ErroApi, type AcessoLocal } from '@/lib/cliente/acesso';
import { formatarCotas, formatarReais, MICRO, paraCentesimo, reaisParaCentavos, valorResgateCentavos, PARAMETROS_CATALOGO } from '@/lib/dinheiro';
import { LogoGlina } from '@/components/linha';
import { AlertaRecuperacao } from './Protecao';
import { GlosaAssinada } from '@/components/GlosaAssinada';

type Posicao = {
  cotasMicro: number;
  cotas: string;
  valorEstimado: string;
  valorEstimadoCentavos: number;
  valorCotaCentavosUsd: number;
  cambioMilesimos: number;
  liberadoEm: string | null;
  carenciaSegundos: number;
  tipoAcesso: 'passkey' | 'local';
  pixPendente: { id: string; codigo: string; valor: string; expiraEm: string | null } | null;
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
  cotasMicro: number;
  valorEstimadoCentavos: number;
  pagoEm: string | null;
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
  useEffect(() => avisarPalco('resgate', etapa), [etapa]);
  const [modo, setModo] = useState<'tudo' | 'metade' | 'outro'>('tudo');
  const [valorOutro, setValorOutro] = useState('');
  const [resgate, setResgate] = useState<ResgateIniciado | null>(null);
  const [visao, setVisao] = useState<VisaoResgate | null>(null);
  /** Resgate mostrado na tela de acompanhamento: o que acabou de ser assinado ou um antigo da lista. */
  const [acompanhado, setAcompanhado] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [agora, setAgora] = useState(() => Date.now());

  /** Troca de tela com transição; toda troca limpa o aviso da tela anterior. */
  const irPara = useCallback((nova: Etapa, direcao: Direcao = 'frente') => {
    setErro(null);
    transicionar(() => setEtapa(nova), direcao);
  }, []);

  const carregar = useCallback(async () => {
    const r = await fetch('/api/posicao', { cache: 'no-store' });
    if (r.status === 401) return setSemSessao(true);
    setPos(await r.json());
  }, []);

  useEffect(() => {
    try {
      sessionStorage.setItem('glina-no-app', '1'); // permite que "← Voltar" das páginas avulsas volte para cá
    } catch {
      /* ok */
    }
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
      const cotasMicro = escolha(pos).cotasMicro;
      const r = await postar<ResgateIniciado>('/api/resgates', { cotasMicro, sessao });
      setResgate(r);
      irPara('autorizar');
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
      setVisao(null);
      setAcompanhado(resgate.id);
      irPara('acompanhando');
    } catch (e) {
      setErro(e instanceof ErroApi ? e.message : 'A autorização não foi concluída. Nada saiu do seu nome. Toque de novo quando quiser.');
    } finally {
      setOcupado(false);
    }
  }

  useEffect(() => {
    if (etapa !== 'acompanhando' || !acompanhado) return;
    let vivo = true;
    const consultar = async () => {
      try {
        const r = await fetch(`/api/resgates/${acompanhado}`, { cache: 'no-store' });
        if (r.ok && vivo) setVisao(await r.json());
      } catch {
        /* sem conexão: tenta no próximo ciclo */
      }
    };
    consultar();
    const t = setInterval(consultar, 900);
    return () => {
      vivo = false;
      clearInterval(t);
    };
  }, [etapa, acompanhado]);

  /** Quantas cotas resgatar: tudo, metade ou um valor em reais digitado pela pessoa. */
  function escolha(p: Posicao): { cotasMicro: number; aviso: string | null } {
    if (modo === 'tudo') return { cotasMicro: p.cotasMicro, aviso: null };
    // Metade em centésimos de cota: assim "resgatou" + "sobrou" somam exatamente o total da tela.
    if (modo === 'metade') return { cotasMicro: paraCentesimo(Math.floor(p.cotasMicro / 2)), aviso: null };
    const centavos = reaisParaCentavos(valorOutro);
    if (!centavos) return { cotasMicro: 0, aviso: null };
    if (centavos > p.valorEstimadoCentavos) return { cotasMicro: 0, aviso: `Você tem cerca de ${p.valorEstimado}. Escolha um valor menor.` };
    // Arredonda para cima (sem passar do total): quem pede R$ 500 recebe pelo menos R$ 500.
    const cotasMicro = Math.min(p.cotasMicro, paraCentesimo((centavos / p.valorEstimadoCentavos) * p.cotasMicro, 'cima'));
    if (cotasMicro < MICRO / 100) return { cotasMicro: 0, aviso: 'Esse valor é pequeno demais para resgatar.' };
    return { cotasMicro, aviso: null };
  }

  /** Quanto a pessoa recebe por um número de cotas: a mesma conta que o servidor faz no pedido. */
  const reaisDe = (p: Posicao, cotasMicro: number) =>
    formatarReais(valorResgateCentavos(cotasMicro, p.valorCotaCentavosUsd ?? 1000, { ...PARAMETROS_CATALOGO, cambioMilesimos: p.cambioMilesimos ?? PARAMETROS_CATALOGO.cambioMilesimos }));

  /**
   * Sair: encerra a sessão, mas mantém o acesso guardado neste aparelho. Assim, "Entrar" traz as
   * cotas de volta. Quem quer trocar de pessoa usa "Não é você? Usar outro acesso" na entrada.
   */
  async function sair() {
    try {
      await fetch('/api/sessao', { method: 'DELETE' });
    } catch {
      /* sem conexão: a sessão expira sozinha */
    }
    location.href = `/app${sessao ? `?s=${sessao}` : ''}`;
  }

  /** "Desistir" do Pix que ficou aberto: encerra a cobrança (nada foi cobrado). */
  async function desistirDoPix(id: string) {
    setOcupado(true);
    try {
      await postar(`/api/pedidos/${id}/desistir`, {});
    } catch {
      /* a cobrança vence sozinha em poucos minutos */
    } finally {
      setOcupado(false);
      carregar();
    }
  }

  function abrirResgate(id: string) {
    setVisao(null);
    setAcompanhado(id);
    irPara('acompanhando');
  }

  function voltarParaPosicao() {
    setErro(null);
    transicionar(() => {
      setEtapa('posicao');
      setResgate(null);
      setVisao(null);
      setAcompanhado(null);
    }, 'tras');
    carregar();
  }

  if (semSessao) {
    return (
      <Moldura>
        <Titulo>
          Para ver suas cotas,
          <br />
          <span className="tom">entre primeiro.</span>
        </Titulo>
        <FalaDaLina pose="pensando">Seu acesso fica no seu celular. É só confirmar com o rosto ou a digital.</FalaDaLina>
        <Link href="/app" className="botao-principal mt-8">
          Entrar
        </Link>
      </Moldura>
    );
  }
  if (!pos) {
    return (
      <Moldura>
        <div className="flex flex-1 items-center justify-center">
          <Lina pose="prancheta" tamanho={150} className="pulso" />
        </div>
      </Moldura>
    );
  }

  const cotasTotais = pos.cotasMicro / MICRO;

  if (etapa === 'lina') {
    return (
      <Moldura voltar={() => irPara('posicao', 'tras')}>
        <div className="surgir flex flex-1 flex-col" data-testid="lina-explica">
          <div className="mb-2 flex justify-center">
            <Lina pose="alerta" tamanho={170} />
          </div>
          <Titulo rotulo="Antes de resgatar">
            Deixa eu te
            <br />
            <span className="tom">explicar uma coisa.</span>
          </Titulo>
          <ol className="border-t-[1.5px] border-tinta text-[17px] leading-snug">
            <li className="flex gap-3 border-b border-cacau-300 py-3">
              <span className="w-4 shrink-0 font-display font-semibold">1</span>
              <span>
                <b>Esta decisão é só sua.</b> Ninguém, nem a Glina, consegue resgatar suas cotas por você.
              </span>
            </li>
            <li className="flex gap-3 border-b border-cacau-300 py-3">
              <span className="w-4 shrink-0 font-display font-semibold">2</span>
              <span>
                Ao confirmar, as cotas <b>deixam de ser suas</b> e fica um registro público do seu pedido, que qualquer pessoa pode conferir.
              </span>
            </li>
            <li className="flex gap-3 border-b border-cacau-300 py-3">
              <span className="w-4 shrink-0 font-display font-semibold">3</span>
              <span>
                O banco que guarda o dinheiro <b>confere esse registro</b> antes de mandar o Pix de volta para você.
              </span>
            </li>
          </ol>
          <div className="mt-auto space-y-3 pt-6">
            <button className="botao-principal" onClick={() => irPara('quantidade')} data-testid="entendi">
              Entendi, quero continuar
            </button>
            <button className="botao-secundario" onClick={() => irPara('posicao', 'tras')}>
              Agora não
            </button>
          </div>
        </div>
      </Moldura>
    );
  }

  if (etapa === 'quantidade') {
    const { cotasMicro, aviso } = escolha(pos);
    const metadeMicro = paraCentesimo(Math.floor(pos.cotasMicro / 2));
    const opcoes: { id: 'tudo' | 'metade' | 'outro'; rotulo: string; valor: string; reais?: string }[] = [
      { id: 'tudo', rotulo: 'Tudo', valor: pos.cotas, reais: `≈ ${pos.valorEstimado}` },
      { id: 'metade', rotulo: 'Metade', valor: formatarCotas(metadeMicro), reais: `≈ ${reaisDe(pos, metadeMicro)}` },
      { id: 'outro', rotulo: 'Outro valor', valor: 'R$' },
    ];
    return (
      <Moldura voltar={() => irPara('lina', 'tras')} avatar="alerta">
        <div className="surgir flex flex-1 flex-col">
          <Titulo sub={`Você tem ${pos.cotas} cotas, cerca de ${pos.valorEstimado}.`}>
            Quanto você
            <br />
            <span className="tom">quer resgatar?</span>
          </Titulo>
          <div className="grid grid-cols-3 gap-2">
            {opcoes.map((o) => (
              <button
                key={o.id}
                onClick={() => setModo(o.id)}
                aria-pressed={modo === o.id}
                className={`border-[1.5px] px-3 py-3.5 text-left ${modo === o.id ? 'border-tinta bg-tinta text-creme-100' : 'border-cacau-300 text-tinta'}`}
              >
                <div className="l-rotulo text-[11.5px] opacity-80">{o.rotulo}</div>
                <div className="mt-1 font-numero text-[22px] font-medium tabular-nums">{o.valor}</div>
                {o.reais && <div className="mt-0.5 font-numero text-[13px] tabular-nums opacity-80">{o.reais}</div>}
              </button>
            ))}
          </div>
          {modo === 'outro' && (
            <label className="mt-5 block">
              <span className="l-rotulo">Quanto você quer receber</span>
              <div className="mt-1 flex items-baseline gap-1 border-b-[1.5px] border-tinta pb-1 focus-within:border-pessego-500">
                <span className="l-numero text-[28px] text-tinta-suave">R$</span>
                <input
                  inputMode="decimal"
                  autoFocus
                  placeholder="0"
                  value={valorOutro}
                  onChange={(e) => setValorOutro(e.target.value.replace(/[^\d.,]/g, ''))}
                  className="l-numero w-full min-w-0 bg-transparent text-[44px] text-tinta outline-none placeholder:text-cacau-300"
                  aria-label="Valor do resgate em reais"
                  data-testid="valor-resgate"
                />
              </div>
              <span className="mt-1.5 block text-[15px] text-tinta-suave">
                {aviso ?? (cotasMicro > 0 ? `≈ ${formatarCotas(cotasMicro)} cotas · você recebe cerca de ${reaisDe(pos, cotasMicro)}` : 'Digite quanto quer receber de volta.')}
              </span>
            </label>
          )}
          <div className="mt-6">
            <BarrasCotas cotas={cotasTotais} altura={40} espessura={2} cor="#CFC7B8" corDestaque="#241F1B" destacar={cotasMicro / MICRO} legendaCor="#5C5650" />
            <p className="mt-2 text-[14px] text-tinta-suave">Cada linha, uma cota. As escuras são as que você vai resgatar.</p>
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

  // A decisão consciente: aqui a tecnologia aparece de propósito, em português e em destaque.
  if (etapa === 'autorizar' && resgate) {
    const resgatar = resgate.cotas;
    const resgatarNumero = Number(resgatar.replace(/\./g, '').replace(',', '.'));
    return (
      <div className="mx-auto flex min-h-dvh w-full max-w-[460px] flex-col">
        <div className="px-[22px] pb-5" style={{ paddingTop: 'max(18px, env(safe-area-inset-top))' }}>
          <div className="flex items-center justify-between">
            <AvatarLina pose="alerta" />
            <button
              onClick={() => irPara('quantidade', 'tras')}
              disabled={ocupado}
              className="py-2 font-display text-[16px] font-medium disabled:opacity-40"
              aria-label="Voltar"
            >
              ← Voltar
            </button>
          </div>
          <div className="l-rotulo mt-4">Suas cotas</div>
          <Numero texto={pos.cotas} tamanho={56} />
          <div className="mt-3">
            <BarrasCotas cotas={cotasTotais} altura={28} espessura={2} cor="#8F8578" corDestaque="#241F1B" destacar={resgatarNumero} legendaCor="#5C5650" />
          </div>
        </div>
        <div className="l-coral surgir flex flex-1 flex-col gap-3 bg-erro px-[22px] pt-5 text-[#FFF3EC]" style={{ paddingBottom: 'max(22px, env(safe-area-inset-bottom))' }}>
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="flex h-7 w-7 items-center justify-center border-[1.5px] border-[#FFF3EC] font-display font-semibold" aria-hidden>
                !
              </span>
              <h1 className="l-rotulo text-[14px]">Esta decisão é sua</h1>
            </div>
            <button className="text-[16px] underline underline-offset-4 disabled:opacity-40" onClick={() => irPara('posicao', 'tras')} disabled={ocupado}>
              Agora não
            </button>
          </div>
          <div>
            <div className="text-[18px]">Resgatar</div>
            <div className="flex items-baseline">
              <Numero texto={resgatar} tamanho={68} />
              <span className="ml-2 font-display text-[24px]">cotas</span>
            </div>
            <div className="text-[18px]">
              Você recebe cerca de <b>{resgate.valorEstimado}</b>
            </div>
            <div className="mt-1 text-[14px] opacity-85">O câmbio do dia pode mudar o valor final.</div>
          </div>
          <ol className="text-[16px] leading-snug">
            {['As cotas saem da sua conta.', 'O dinheiro vai para o seu banco (simulação).', 'Depois de assinado, não dá para desfazer.'].map((t, i) => (
              <li key={t} className={`flex gap-3 border-t border-[#D88D72] py-2.5 ${i === 2 ? 'border-b' : ''}`}>
                <span className="w-4 shrink-0 font-display font-semibold">{i + 1}</span>
                <span>{t}</span>
              </li>
            ))}
          </ol>
          <section className="border-[1.5px] border-[#FFF3EC]/70 p-3.5">
            <h2 className="l-rotulo mb-1.5 text-[12px] opacity-85">O texto que você assina</h2>
            <p translate="no" className="text-[16px] leading-snug" data-testid="texto-resgate">
              {resgate.texto}
            </p>
            <GlosaAssinada texto={resgate.texto} />
          </section>
          {erro && (
            <div role="alert" className="bg-[#FFF3EC] px-4 py-3 text-[16px] leading-snug text-erro">
              {erro}
            </div>
          )}
          <div className="flex-1" />
          <button className="botao-principal coral" onClick={autorizar} disabled={ocupado} data-testid="autorizar-resgate">
            {ocupado ? <Carregando texto="Aguardando sua confirmação…" /> : 'Assinar'}
          </button>
          <p className="text-center text-[14px] opacity-85">Você não paga nada para assinar.</p>
        </div>
      </div>
    );
  }

  if (etapa === 'acompanhando' && acompanhado) {
    // A custódia pode rodar a conferência mais de uma vez; uma verificação vale como feita se passou em alguma delas.
    const feitas = new Map<string, boolean>();
    for (const a of visao?.detalhes.auditoria ?? []) feitas.set(a.verificacao, (feitas.get(a.verificacao) ?? false) || a.aprovado);
    const pago = visao?.estado === 'PAGO';
    const recusado = visao?.estado === 'RECUSADO';
    return (
      <Moldura avatar={pago ? 'comemorando' : 'prancheta'}>
        <div className="surgir flex flex-1 flex-col" data-testid="resgate-acompanhando">
          {pago && visao ? (
            <div className="mb-6">
              <div className="l-rotulo text-sucesso">Resgate concluído</div>
              <h1 className="l-titulo mt-2">
                Pix de {formatarReais(visao.valorEstimadoCentavos)}
                <br />
                <span className="tom">a caminho.</span>
              </h1>
            </div>
          ) : (
            <Titulo sub="O banco que guarda o dinheiro confere cada ponto antes de pagar.">
              Conferindo
              <br />
              <span className="tom">seu pedido…</span>
            </Titulo>
          )}
          {visao && (
            <div className="border-t-[1.5px] border-tinta">
              <Linha rotulo="Pedido" valor={visao.codigo} />
              <Linha rotulo="Cotas resgatadas" valor={(visao.cotasMicro / MICRO).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} />
              <Linha rotulo="Valor" valor={formatarReais(visao.valorEstimadoCentavos)} />
              {visao.pagoEm && <Linha rotulo="Pago em" valor={new Date(visao.pagoEm).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })} />}
              {visao.detalhes.linkTransacao && (
                <Linha
                  rotulo="Onde conferir"
                  valor={
                    <a className="l-link" href={visao.detalhes.linkTransacao} target="_blank" rel="noreferrer">
                      Registro público ›
                    </a>
                  }
                />
              )}
            </div>
          )}
          <h2 className="l-rotulo mb-1 mt-6 text-tinta-suave">A conferência do banco</h2>
          <ol className="border-t-[1.5px] border-tinta">
            {Object.entries(VERIFICACOES).map(([chave, rotulo]) => (
              <Passo key={chave} estado={feitas.get(chave) ? 'feito' : feitas.has(chave) ? 'depois' : 'agora'}>
                {rotulo}
              </Passo>
            ))}
          </ol>
          {recusado && (
            <div className="mt-4">
              <Aviso tom="erro">A conferência encontrou um problema e o pagamento não foi liberado. Nada saiu do seu nome.</Aviso>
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
                {visao.detalhes.transacao && <LinhaTecnica rotulo="Registro do pedido">{visao.detalhes.transacao}</LinhaTecnica>}
              </CamadaTecnica>
            </div>
          )}
          <div className="mt-auto pt-6">
            <button className="botao-principal" onClick={voltarParaPosicao}>
              Voltar ao início
            </button>
          </div>
        </div>
      </Moldura>
    );
  }

  // Início: o centro do app. Todo "voltar" e todo fim de fluxo chegam aqui.
  const situacaoResgate = (estado: string) => (estado === 'PAGO' ? 'pago' : estado === 'RECUSADO' ? 'recusado' : 'em andamento');
  const podeResgatar = pos.cotasMicro > 0 && faltaMs <= 0;
  const linkInvestir = `/app?investir=1${sessao ? `&s=${sessao}` : ''}`;
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[460px] flex-col">
      <div className="flex flex-1 flex-col px-[22px] pb-6" style={{ paddingTop: 'max(18px, env(safe-area-inset-top))' }}>
        <header className="mb-6 flex min-h-[52px] items-center justify-between">
          <LogoGlina altura={26} />
          {/* Botão pequeno de verdade (borda + fundo). Só o texto no canto quase não parecia clicável.
              O pêssego claro deixa o botão visível sem competir com "Investir". */}
          <button
            onClick={sair}
            className="foco rounded-full border-[1.5px] border-tinta bg-pessego-300/35 px-4 py-1.5 font-display text-[15px] font-medium text-tinta active:scale-[0.97]"
            data-testid="sair"
          >
            Sair
          </button>
        </header>
        <main className="surgir flex flex-1 flex-col" data-testid="minhas-cotas">
          <div className="mb-5 flex items-center gap-3">
            <AvatarLina pose="ola" />
            <p className="text-[17px] leading-snug">
              {pos.cotasMicro > 0 || pos.compras.length > 0
                ? 'Olá! Aqui está o seu investimento.'
                : 'Olá! Você ainda não tem cotas. Toque em Investir para começar.'}
            </p>
          </div>

          <AlertaRecuperacao />

          {pos.pixPendente && (
            <section className="mb-6 border-[1.5px] border-tinta p-4" data-testid="pix-pendente">
              <span className="l-rotulo">Pix aguardando pagamento</span>
              <p className="mt-1 text-[16px] leading-snug">
                Sua compra de <b>{pos.pixPendente.valor}</b> ainda não foi paga.
                {pos.pixPendente.expiraEm && (
                  <> O código vale até {new Date(pos.pixPendente.expiraEm).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}.</>
                )}
              </p>
              <div className="mt-3 grid grid-cols-2 gap-3">
                <Link
                  className="botao-principal compacto"
                  href={`/app?pedido=${encodeURIComponent(pos.pixPendente.id)}${sessao ? `&s=${sessao}` : ''}`}
                  data-testid="continuar-pix"
                >
                  Pagar
                </Link>
                <button className="botao-secundario text-[15px]" onClick={() => desistirDoPix(pos.pixPendente!.id)} disabled={ocupado}>
                  Desistir
                </button>
              </div>
            </section>
          )}

          <span className="l-rotulo">Suas cotas</span>
          <div data-testid="total-cotas">
            <Numero texto={pos.cotas} tamanho={64} />
          </div>
          <span className="mt-1 text-[16px] text-tinta-suave">Cerca de {pos.valorEstimado} hoje · Fundo Global Glina (demonstração)</span>
          {pos.cotasMicro > 0 && (
            <div className="mt-4">
              <BarrasCotas cotas={cotasTotais} altura={34} espessura={2} cor="#241F1B" legendaCor="#5C5650" />
              <p className="mt-1.5 text-[14px] text-tinta-suave">Cada linha, uma cota. Registradas em seu nome.</p>
            </div>
          )}

          <div className="mt-6 grid grid-cols-2 gap-3">
            <Link href={linkInvestir} className="botao-principal compacto" data-testid="investir">
              Investir
            </Link>
            <button className="botao-principal compacto claro border-[1.5px] border-tinta" disabled={!podeResgatar} onClick={() => irPara('lina')} data-testid="resgatar">
              Resgatar
            </button>
          </div>
          {pos.cotasMicro > 0 && faltaMs > 0 && (
            <p className="mt-2 text-right text-[14px] text-tinta-suave" data-testid="carencia">
              Resgate libera em <b className="tabular-nums">{formatarTempo(faltaMs)}</b> (na versão real, 30 dias; aqui, {Math.round(pos.carenciaSegundos / 60)} min).
            </p>
          )}

          <section className="mt-8">
            <h2 className="l-rotulo mb-1">Comprovantes</h2>
            <div className="border-t-[1.5px] border-tinta">
              {pos.compras.length === 0 && pos.resgates.length === 0 && (
                <p className="py-3 text-[15px] text-tinta-suave">Seus comprovantes aparecem aqui depois da primeira compra.</p>
              )}
              {pos.compras.map((c) => (
                <Link key={c.id} href={`/recibo/${c.id}`} className="block">
                  <Linha rotulo={`Compra · ${new Date(c.em).toLocaleDateString('pt-BR')}`} valor={`+${c.cotas} cotas ›`} />
                </Link>
              ))}
              {pos.resgates.map((r) => (
                <button key={r.id} className="block w-full text-left" onClick={() => abrirResgate(r.id)}>
                  <Linha rotulo={`Resgate · ${situacaoResgate(r.estado)}`} valor={`${r.valor} ›`} />
                </button>
              ))}
            </div>
          </section>

          <section className="mt-8 border-t-[1.5px] border-tinta pt-1">
            <details className="border-b border-cacau-300 py-3">
              <summary className="cursor-pointer select-none text-[16px] font-medium">Quem pode mexer nas minhas cotas?</summary>
              <p className="mt-2 text-[15.5px] leading-snug text-tinta-suave">
                {pos.tipoAcesso === 'local' ? 'Só você, com o acesso guardado neste navegador.' : 'Só você, com o seu rosto ou a sua digital.'} A Glina não consegue mover
                suas cotas. Ela só pode pausar o fundo se um órgão regulador mandar, e isso fica registrado publicamente.
              </p>
            </details>
            <Link href="/app/acesso" className="block py-3 text-[16px] font-medium" data-testid="proteger-acesso">
              Proteger meu acesso · e se eu perder o celular? ›
            </Link>
          </section>
        </main>
      </div>
      <RodapeDemo />
    </div>
  );
}

function formatarTempo(ms: number) {
  const s = Math.ceil(ms / 1000);
  const m = Math.floor(s / 60);
  return m > 0 ? `${m} min ${String(s % 60).padStart(2, '0')} s` : `${s} s`;
}
