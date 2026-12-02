'use client';

// A jornada de compra no celular. Linguagem comum do começo ao fim; a parte técnica existe,
// mas só dentro de "Detalhes técnicos".

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import type { Hex } from 'viem';
import { Lina, FalaDaLina } from '@/components/Lina';
import { Qr } from '@/components/Qr';
import { CamadaTecnica, LinhaTecnica } from '@/components/CamadaTecnica';
import { Moldura, Titulo, Aviso, Linha, Carregando, Passo, Cronometro } from './pecas';
import { BancoFicticio } from './BancoFicticio';
import {
  assinar,
  biometriaDisponivel,
  criarAcessoComBiometria,
  criarAcessoSemBiometria,
  entrar,
  postar,
  ErroApi,
} from '@/lib/cliente/acesso';
import { navegadorEmbutidoQueBloqueia } from '@/lib/cliente/navegador';
import { formatarCotas, formatarReais, reaisParaCentavos } from '@/lib/dinheiro';
import type { VisaoPedido } from '@/lib/servicos/pedidos';

type Etapa = 'carregando' | 'inicio' | 'criando' | 'sem-biometria' | 'valor' | 'confirmar' | 'pix' | 'acompanhando' | 'recibo' | 'falha';

type PedidoCriado = {
  id: string;
  codigo: string;
  texto: string;
  desafio: { id: string; desafio: Hex };
  previa: { cotasMicro: number; linhas: { rotulo: string; valor: string }[]; cotas: string; valorCota: string; cenario: string };
};

const CHAVE_INICIO = 'glina-inicio-jornada';
const VALORES_RAPIDOS = [50_000, 100_000, 500_000];

export function Jornada() {
  const router = useRouter();
  const params = useSearchParams();
  const sessao = params.get('s');

  const [etapa, setEtapa] = useState<Etapa>('carregando');
  const [inicio, setInicio] = useState<number | null>(null);
  const [voltouAgora, setVoltouAgora] = useState(false);
  const [valorTexto, setValorTexto] = useState('1.000');
  const [pedido, setPedido] = useState<PedidoCriado | null>(null);
  const [visao, setVisao] = useState<VisaoPedido | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [bancoAberto, setBancoAberto] = useState(false);
  const [temBiometria, setTemBiometria] = useState<boolean | null>(null);
  const fimRef = useRef<number | null>(null);

  // Abertura: navegador embutido? já tem acesso?
  useEffect(() => {
    const embutido = navegadorEmbutidoQueBloqueia(navigator.userAgent);
    if (embutido) {
      router.replace(`/abrir-no-safari?app=${encodeURIComponent(embutido)}&volta=${encodeURIComponent(location.pathname + location.search)}`);
      return;
    }
    biometriaDisponivel().then(setTemBiometria);
    try {
      const salvo = sessionStorage.getItem(CHAVE_INICIO);
      if (salvo) setInicio(Number(salvo));
    } catch {
      /* ok */
    }
    fetch('/api/sessao')
      .then((r) => r.json())
      .then((d: { usuario: unknown }) => {
        if (d.usuario) {
          setVoltouAgora(true);
          setEtapa('valor');
        } else setEtapa('inicio');
      })
      .catch(() => setEtapa('inicio'));
  }, [router]);

  const comecarCronometro = useCallback(() => {
    const t = Date.now();
    setInicio(t);
    fimRef.current = null;
    try {
      sessionStorage.setItem(CHAVE_INICIO, String(t));
    } catch {
      /* ok */
    }
    return t;
  }, []);

  // ───────── ações ─────────

  async function experimentar(forcar = false) {
    comecarCronometro();
    setErro(null);
    // Sem leitor biométrico neste aparelho (ex.: computador sem Windows Hello): em vez de abrir
    // um diálogo do sistema que confunde, explicamos e oferecemos os dois caminhos.
    if (temBiometria === false && !forcar) {
      setEtapa('sem-biometria');
      return;
    }
    setEtapa('criando');
    try {
      await criarAcessoComBiometria();
      setEtapa('valor');
    } catch (e) {
      const nome = (e as Error)?.name ?? '';
      const msg = String((e as Error)?.message ?? '');
      if (nome === 'NotAllowedError' || /not allowed|cancel/i.test(msg)) {
        setErro('A confirmação foi cancelada. Quando quiser, toque de novo.');
        setEtapa(temBiometria === false ? 'sem-biometria' : 'inicio');
      } else {
        setEtapa('sem-biometria');
      }
    }
  }

  async function semBiometria() {
    setErro(null);
    setOcupado(true);
    try {
      if (!inicio) comecarCronometro();
      await criarAcessoSemBiometria();
      setEtapa('valor');
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  async function entrarDeNovo() {
    setErro(null);
    setOcupado(true);
    try {
      await entrar();
      setVoltouAgora(true);
      setEtapa('valor');
    } catch (e) {
      setErro(e instanceof ErroApi ? e.message : 'Não conseguimos confirmar seu acesso neste aparelho.');
    } finally {
      setOcupado(false);
    }
  }

  async function continuarComValor() {
    setErro(null);
    setOcupado(true);
    const t = inicio ?? comecarCronometro();
    try {
      const p = await postar<PedidoCriado>('/api/pedidos', {
        valorCentavos: reaisParaCentavos(valorTexto),
        sessao,
        inicioJornada: new Date(t).toISOString(),
      });
      setPedido(p);
      setEtapa('confirmar');
    } catch (e) {
      if (e instanceof ErroApi && e.codigo === 'sem_sessao') setEtapa('inicio');
      setErro((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  async function confirmar() {
    if (!pedido) return;
    setErro(null);
    setOcupado(true);
    try {
      const assinatura = await assinar(pedido.desafio.desafio);
      const v = await postar<VisaoPedido>(`/api/pedidos/${pedido.id}/consentimento`, { desafioId: pedido.desafio.id, assinatura });
      setVisao(v);
      setEtapa('pix');
    } catch (e) {
      if (e instanceof ErroApi && e.codigo === 'desafio_expirado') {
        await continuarComValor();
        return;
      }
      setErro(e instanceof ErroApi ? e.message : 'A confirmação foi cancelada. Toque de novo para confirmar.');
    } finally {
      setOcupado(false);
    }
  }

  async function pagarNoBanco() {
    const r = await postar<{ pago: boolean; mensagem: string }>('/api/banco/pagar', { txid: visao!.pix!.txid });
    if (r.pago) {
      // Atualiza o estado antes de trocar de tela (evita mostrar "ainda não recebemos").
      const atual = await fetch(`/api/pedidos/${visao!.id}`, { cache: 'no-store' }).then((x) => (x.ok ? x.json() : null)).catch(() => null);
      if (atual) setVisao(atual as VisaoPedido);
      setBancoAberto(false);
      setEtapa('acompanhando');
    }
    return r;
  }

  // Acompanhamento: consulta o estado até ficar final.
  useEffect(() => {
    if (!visao || !['pix', 'acompanhando'].includes(etapa)) return;
    let vivo = true;
    const t = setInterval(async () => {
      try {
        const r = await fetch(`/api/pedidos/${visao.id}`, { cache: 'no-store' });
        if (!r.ok) return;
        const v = (await r.json()) as VisaoPedido;
        if (!vivo) return;
        setVisao(v);
        if (v.estado !== 'AGUARDANDO_PAGAMENTO' && etapa === 'pix') setEtapa('acompanhando');
        if (v.estado === 'CONCLUIDO') {
          fimRef.current = Date.now();
          setEtapa('recibo');
        } else if (v.final) setEtapa('falha');
      } catch {
        /* sem conexão: tenta no próximo ciclo */
      }
    }, 800);
    return () => {
      vivo = false;
      clearInterval(t);
    };
  }, [visao, etapa]);

  function recomecar() {
    setPedido(null);
    setVisao(null);
    setErro(null);
    comecarCronometro();
    setEtapa('valor');
  }

  const cronometro = ['criando', 'valor', 'confirmar', 'pix', 'acompanhando'].includes(etapa) ? inicio : null;

  // ───────── telas ─────────

  if (etapa === 'carregando') {
    return (
      <Moldura>
        <div className="flex flex-1 items-center justify-center">
          <Lina pose="ola" tamanho={120} className="pulso" />
        </div>
      </Moldura>
    );
  }

  if (etapa === 'inicio' || etapa === 'criando') {
    return (
      <Moldura>
        <div className="surgir flex flex-1 flex-col">
          <div className="mt-4 flex justify-center">
            <Lina pose="ola" tamanho={150} />
          </div>
          <Titulo sub="Invista em um fundo global usando Pix. Suas cotas ficam no seu nome, e só você decide quando resgatar.">
            Seu dinheiro no mundo, em menos de um minuto.
          </Titulo>
          <ul className="mb-6 space-y-2 text-[16px] text-tinta-suave">
            <li>✓ Sem senha para criar nem decorar</li>
            <li>✓ Entra com o seu rosto ou digital</li>
            <li>✓ Pagamento com Pix, como você já faz</li>
          </ul>
          {erro && (
            <div className="mb-4">
              <Aviso>{erro}</Aviso>
            </div>
          )}
          <div className="mt-auto space-y-3">
            <button className="botao-principal" onClick={() => experimentar()} disabled={etapa === 'criando'} data-testid="experimentar">
              {etapa === 'criando' ? <Carregando texto="Confirme com seu rosto ou digital…" /> : 'Experimentar agora'}
            </button>
            <button className="botao-secundario" onClick={entrarDeNovo} disabled={ocupado}>
              {ocupado ? 'Entrando…' : 'Já tenho acesso · Entrar'}
            </button>
          </div>
        </div>
      </Moldura>
    );
  }

  if (etapa === 'sem-biometria') {
    return (
      <Moldura voltar={() => setEtapa('inicio')}>
        <div className="surgir flex flex-1 flex-col">
          <FalaDaLina pose="pensando">
            Este aparelho não liberou o reconhecimento de rosto ou digital agora. Tudo bem!
          </FalaDaLina>
          <div className="mt-6 space-y-4 text-[17px] leading-snug text-tinta-suave">
            <p>Você pode continuar com um acesso guardado só neste navegador. Ele serve para conhecer a demonstração.</p>
            <p>No celular, com Face ID, a experiência é a completa: abra este endereço no Safari ou no Chrome.</p>
          </div>
          {erro && (
            <div className="mt-4">
              <Aviso tom="erro">{erro}</Aviso>
            </div>
          )}
          <div className="mt-auto space-y-3 pt-6">
            <button className="botao-principal" onClick={semBiometria} disabled={ocupado} data-testid="sem-biometria">
              {ocupado ? <Carregando texto="Preparando…" /> : 'Continuar sem biometria (demonstração)'}
            </button>
            <button className="botao-secundario" onClick={() => experimentar(true)}>
              Usar rosto, digital ou o celular
            </button>
          </div>
        </div>
      </Moldura>
    );
  }

  if (etapa === 'valor') {
    const centavos = reaisParaCentavos(valorTexto);
    return (
      <Moldura cronometro={cronometro}>
        <div className="surgir flex flex-1 flex-col">
          {voltouAgora && <p className="mb-2 text-[16px] text-sucesso">Que bom te ver de novo.</p>}
          <Titulo sub="Mínimo de R$ 100. Você vê todos os custos antes de confirmar.">Quanto você quer investir?</Titulo>
          <label className="block">
            <span className="sr-only">Valor em reais</span>
            <div className="flex items-baseline gap-2 rounded-2xl bg-creme-50 px-5 py-4 ring-1 ring-creme-300 focus-within:ring-2 focus-within:ring-pessego-500">
              <span className="text-[24px] font-semibold text-tinta-suave">R$</span>
              <input
                inputMode="decimal"
                value={valorTexto}
                onChange={(e) => setValorTexto(e.target.value.replace(/[^\d.,]/g, ''))}
                className="w-full bg-transparent font-display text-[40px] font-bold tabular-nums text-tinta outline-none"
                data-testid="valor"
                aria-label="Valor em reais"
              />
            </div>
          </label>
          <div className="mt-3 flex gap-2">
            {VALORES_RAPIDOS.map((v) => (
              <button
                key={v}
                onClick={() => setValorTexto((v / 100).toLocaleString('pt-BR'))}
                className={`flex-1 rounded-xl py-3 text-[16px] font-semibold ring-1 ${centavos === v ? 'bg-tinta text-creme-50 ring-tinta' : 'bg-creme-50 text-tinta ring-creme-300'}`}
              >
                {formatarReais(v).replace(',00', '')}
              </button>
            ))}
          </div>
          {erro && (
            <div className="mt-4">
              <Aviso tom="erro">{erro}</Aviso>
            </div>
          )}
          <div className="mt-auto pt-6">
            <button className="botao-principal" onClick={continuarComValor} disabled={ocupado || centavos < 10_000} data-testid="continuar-valor">
              {ocupado ? <Carregando texto="Calculando…" /> : 'Ver quanto vou receber'}
            </button>
          </div>
        </div>
      </Moldura>
    );
  }

  if (etapa === 'confirmar' && pedido) {
    return (
      <Moldura cronometro={cronometro} voltar={() => setEtapa('valor')}>
        <div className="surgir flex flex-1 flex-col">
          <Titulo>
            Você recebe <span className="text-pessego-700">{pedido.previa.cotas} cotas</span>
          </Titulo>
          <div className="rounded-2xl bg-creme-50 px-4 py-2 ring-1 ring-creme-300">
            {pedido.previa.linhas.map((l) => (
              <Linha key={l.rotulo} rotulo={l.rotulo} valor={l.valor} />
            ))}
            <div className="border-t border-creme-200">
              <Linha forte rotulo={`Cotas (${pedido.previa.valorCota} cada)`} valor={pedido.previa.cotas} />
            </div>
          </div>
          <section className="mt-5 rounded-2xl border-2 border-pessego-400 bg-creme-50 p-4" aria-labelledby="autorizacao">
            <h2 id="autorizacao" className="mb-2 text-[14px] font-bold uppercase tracking-wide text-pessego-700">
              O que você está autorizando
            </h2>
            <p className="text-[17px] leading-snug text-tinta" data-testid="texto-consentimento">
              {pedido.texto}
            </p>
          </section>
          {erro && (
            <div className="mt-4">
              <Aviso tom="erro">{erro}</Aviso>
            </div>
          )}
          <div className="mt-auto pt-6">
            <button className="botao-principal" onClick={confirmar} disabled={ocupado} data-testid="confirmar">
              {ocupado ? <Carregando texto="Confirmando…" /> : 'Confirmar com rosto ou digital'}
            </button>
            <p className="mt-2 text-center text-[13px] text-cacau-500">Sua confirmação vale só para este pedido.</p>
          </div>
        </div>
      </Moldura>
    );
  }

  if (etapa === 'pix' && visao?.pix) {
    return (
      <Moldura cronometro={cronometro}>
        <div className="surgir flex flex-1 flex-col">
          <Titulo sub="Pague pelo app do seu banco. Assim que o Pix chegar, registramos suas cotas.">Agora é só o Pix</Titulo>
          <div className="flex flex-col items-center rounded-2xl bg-creme-50 p-5 ring-1 ring-creme-300">
            <Qr texto={visao.pix.copiaECola ?? ''} tamanho={180} rotulo="QR Code de demonstração" />
            <div className="mt-3 font-display text-[30px] font-bold tabular-nums">{formatarReais(visao.valorCentavos)}</div>
            <ValidadeCobranca expiraEm={visao.pix.expiraEm} />
            <p className="mt-2 text-center text-[12px] text-cacau-500">QR de demonstração: nenhum banco real consegue pagá-lo.</p>
          </div>
          <div className="mt-auto space-y-3 pt-6">
            <button className="botao-principal" onClick={() => setBancoAberto(true)} data-testid="abrir-banco">
              Pagar no Banco Fictício
            </button>
            <button
              className="botao-secundario"
              onClick={() => navigator.clipboard?.writeText(visao.pix?.copiaECola ?? '').catch(() => {})}
            >
              Copiar código Pix
            </button>
          </div>
        </div>
        {bancoAberto && (
          <BancoFicticio txid={visao.pix.txid} valorCentavos={visao.valorCentavos} aoFechar={() => setBancoAberto(false)} aoPagar={pagarNoBanco} />
        )}
      </Moldura>
    );
  }

  if (etapa === 'acompanhando' && visao) {
    const e = visao.estado;
    const pago = ['PAGO', 'EMITINDO', 'EMISSAO_PENDENTE', 'CONCLUIDO'].includes(e);
    return (
      <Moldura cronometro={cronometro}>
        <div className="surgir flex flex-1 flex-col">
          <Titulo sub="Você pode deixar esta tela aberta. Leva só alguns segundos.">Quase lá…</Titulo>
          <ol className="rounded-2xl bg-creme-50 px-4 py-2 ring-1 ring-creme-300" data-testid="progresso">
            <Passo estado={pago ? 'feito' : 'agora'}>Pix recebido</Passo>
            <Passo estado={e === 'CONCLUIDO' ? 'feito' : pago ? 'agora' : 'depois'}>Registrando as cotas em seu nome</Passo>
            <Passo estado={e === 'CONCLUIDO' ? 'feito' : 'depois'}>Recibo pronto</Passo>
          </ol>
          {e === 'EMISSAO_PENDENTE' && (
            <div className="mt-5">
              <FalaDaLina pose="alerta">
                O registro está demorando mais que o normal. <b>Seu dinheiro está protegido</b> e vamos tentar de novo sozinhos — você não precisa
                pagar outra vez.
              </FalaDaLina>
            </div>
          )}
          {e === 'AGUARDANDO_PAGAMENTO' && (
            <div className="mt-5">
              <Aviso>Ainda não recebemos a confirmação do Pix.</Aviso>
              <button className="botao-secundario mt-3" onClick={() => setEtapa('pix')}>
                Voltar para o Pix
              </button>
            </div>
          )}
        </div>
      </Moldura>
    );
  }

  if (etapa === 'recibo' && visao) {
    const duracao = visao.duracaoJornadaMs ?? (inicio && fimRef.current ? fimRef.current - inicio : null);
    return (
      <Moldura>
        <div className="surgir flex flex-1 flex-col" data-testid="recibo">
          <div className="flex items-center gap-3">
            <Lina pose="comemorando" tamanho={84} />
            <div>
              <div className="text-[15px] font-semibold text-sucesso">Pronto!</div>
              <h1 className="font-display text-[26px] font-extrabold leading-tight">As cotas são suas.</h1>
            </div>
          </div>
          {duracao != null && (
            <div className="mt-4 rounded-2xl bg-tinta px-5 py-4 text-creme-50">
              <div className="text-[13px] uppercase tracking-wide text-pessego-300">Do primeiro toque até aqui</div>
              <div className="font-display text-[40px] font-extrabold tabular-nums" data-testid="duracao">
                {(duracao / 1000).toFixed(1).replace('.', ',')} s
              </div>
            </div>
          )}
          <div className="mt-4 rounded-2xl bg-creme-50 px-4 py-2 ring-1 ring-creme-300">
            <Linha rotulo="Pedido" valor={visao.codigo} />
            <Linha rotulo="Você pagou" valor={formatarReais(visao.valorCentavos)} />
            <Linha forte rotulo="Cotas recebidas" valor={formatarCotas(visao.cotasMicro)} />
            <Linha rotulo="Situação" valor={<span className="font-semibold text-sucesso">Registradas em seu nome</span>} />
            <Linha rotulo="Quando" valor={visao.concluidoEm ? new Date(visao.concluidoEm).toLocaleString('pt-BR') : '—'} />
            <Linha rotulo="Pix" valor={<span className="font-mono text-[12px]">{visao.detalhes.endToEndId}</span>} />
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3">
            {visao.detalhes.linkTransacao && (
              <a className="botao-secundario text-center text-[15px]" href={visao.detalhes.linkTransacao} target="_blank" rel="noreferrer">
                Conferir registro
              </a>
            )}
            <Link className="botao-secundario text-center text-[15px]" href={`/recibo/${visao.id}`}>
              Guardar recibo
            </Link>
          </div>
          <div className="mt-4">
            <CamadaTecnica>
              <LinhaTecnica rotulo="Rede">{visao.detalhes.rede}</LinhaTecnica>
              <LinhaTecnica rotulo="Transação de emissão">{visao.detalhes.transacao}</LinhaTecnica>
              <LinhaTecnica rotulo="Identificador do pagamento (bytes32)">{visao.detalhes.pagamentoId}</LinhaTecnica>
              <LinhaTecnica rotulo="Tentativas de emissão">{visao.detalhes.tentativas}</LinhaTecnica>
            </CamadaTecnica>
          </div>
          <div className="mt-auto space-y-3 pt-6">
            <Link className="botao-principal" href={`/app/cotas${sessao ? `?s=${sessao}` : ''}`}>
              Ver minhas cotas
            </Link>
            <button className="botao-secundario" onClick={recomecar}>
              Investir de novo
            </button>
          </div>
        </div>
      </Moldura>
    );
  }

  if (etapa === 'falha' && visao) {
    return (
      <Moldura>
        <div className="surgir flex flex-1 flex-col" data-testid="falha">
          <FalaDaLina pose="alerta">{visao.mensagem}</FalaDaLina>
          <div className="mt-5 rounded-2xl bg-creme-50 px-4 py-2 ring-1 ring-creme-300">
            <Linha rotulo="Pedido" valor={visao.codigo} />
            <Linha rotulo="Valor" valor={formatarReais(visao.valorCentavos)} />
            <Linha rotulo="Cotas emitidas" valor="nenhuma" />
            {visao.devolucao && <Linha rotulo="Devolução do Pix" valor={<span className="font-mono text-[12px]">{visao.devolucao}</span>} />}
          </div>
          <div className="mt-4">
            <CamadaTecnica>
              <LinhaTecnica rotulo="Estado">{visao.estado}</LinhaTecnica>
              <LinhaTecnica rotulo="Motivo">{visao.detalhes.erro ?? '—'}</LinhaTecnica>
            </CamadaTecnica>
          </div>
          <div className="mt-auto pt-6">
            <button className="botao-principal" onClick={recomecar}>
              Tentar de novo
            </button>
          </div>
        </div>
      </Moldura>
    );
  }

  return (
    <Moldura>
      <button className="botao-principal" onClick={() => setEtapa('inicio')}>
        Recomeçar
      </button>
    </Moldura>
  );
}

function ValidadeCobranca({ expiraEm }: { expiraEm: string | Date | null }) {
  const [agora, setAgora] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setAgora(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  if (!expiraEm) return null;
  const s = Math.max(0, Math.round((new Date(expiraEm).getTime() - agora) / 1000));
  const m = Math.floor(s / 60);
  return (
    <div className={`mt-1 text-[14px] ${s < 30 ? 'text-alerta' : 'text-tinta-suave'}`}>
      {s === 0 ? 'Este Pix venceu' : `Vale por ${m > 0 ? `${m} min ` : ''}${s % 60} s`}
    </div>
  );
}

export { Cronometro };
