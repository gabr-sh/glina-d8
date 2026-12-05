'use client';

// "Perdi meu celular" (Glina Recovery, camada de emergência). A pessoa abre o kit de emergência neste
// aparelho (o QR da folha impressa abre esta tela com o kit; o PDF também tem o link), cria uma chave
// nova, e o kit confirma o pedido. Falta a Verificação Glina; depois de uma espera (com as cotas
// bloqueadas e cancelável), a chave perdida sai e a nova entra. Mesma conta, mesmo endereço, mesmas cotas.
// Antes de criar qualquer chave, a tela pergunta se a recuperação está disponível nesta publicação.

import { voltarOuIr } from '@/components/BotaoVoltar';
import { useCallback, useEffect, useState } from 'react';
import type { Hex } from 'viem';
import { useRouter, useSearchParams } from 'next/navigation';
import { FalaDaLina } from '@/components/Lina';
import { Aviso, Carregando, Moldura, Passo, Titulo } from './pecas';
import { textoEspera } from './Protecao';
import { biometriaDisponivel, ErroApi } from '@/lib/cliente/acesso';
import { abrirKit, chaveDoKitAntigo, kitDoEndereco, kitPedePin, PinErrado } from '@/lib/cliente/kit';
import {
  consultarRecuperacao,
  entrarComChaveRecuperada,
  esquecerRecuperacao,
  pedirRecuperacao,
  recuperacaoDisponivelAqui,
  recuperacaoPendente,
  simularPessoaDeConfianca,
  verificarIdentidade,
  type SituacaoRecuperacao,
} from '@/lib/cliente/protecao';

export function Recuperacao() {
  const router = useRouter();
  const sessao = useSearchParams().get('s');
  const [disponivel, setDisponivel] = useState<boolean | null>(null);
  const [kit, setKit] = useState<string | null>(null);
  const [pin, setPin] = useState('');
  const [chaveDoKit, setChaveDoKit] = useState<Hex | null>(null);
  const [temBiometria, setTemBiometria] = useState(false);
  const [s, setS] = useState<SituacaoRecuperacao | null>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    biometriaDisponivel().then(setTemBiometria);
    recuperacaoDisponivelAqui().then(setDisponivel);
    const pendente = recuperacaoPendente();
    if (pendente) consultarRecuperacao(pendente.id).then(setS, () => esquecerRecuperacao());
    // O QR do kit abre esta tela com o kit depois do # (essa parte nunca vai ao servidor). Lido o kit,
    // ele sai do endereço da página, para não ficar no histórico do navegador.
    const k = kitDoEndereco(window.location.hash);
    if (k) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
      setKit(k);
      if (!kitPedePin(k)) abrirKit(k).then(setChaveDoKit, () => setErro('Este kit não pôde ser lido. Confira se o QR é o da sua folha.'));
    }
  }, []);

  const atualizar = useCallback(async () => {
    const p = recuperacaoPendente();
    if (p) setS(await consultarRecuperacao(p.id));
  }, []);

  // Enquanto espera: consulta a cada 2 s (a consulta também dispara a troca quando a espera acaba).
  useEffect(() => {
    if (!s || !['EM_ESPERA', 'EXECUTANDO', 'AGUARDANDO_APROVACOES'].includes(s.estado)) return;
    const t = setInterval(() => atualizar().catch(() => {}), 2000);
    return () => clearInterval(t);
  }, [s, atualizar]);

  async function agir(nome: string, fn: () => Promise<SituacaoRecuperacao | void>) {
    setErro(null);
    setOcupado(nome);
    try {
      const r = await fn();
      if (r) setS(r);
    } catch (e) {
      setErro(e instanceof ErroApi || e instanceof PinErrado ? e.message : 'Não deu certo desta vez. Tente de novo.');
    } finally {
      setOcupado(null);
    }
  }

  async function lerArquivo(arquivo: File | undefined) {
    if (!arquivo) return;
    setErro(null);
    const chave = chaveDoKitAntigo(await arquivo.text());
    if (chave) setChaveDoKit(chave);
    else setErro('Não achamos um kit neste arquivo.');
  }

  // 0 · Nesta publicação a recuperação não está ligada: avisa antes de criar qualquer chave.
  if (!s && disponivel === false) {
    return (
      <Moldura voltar={() => voltarOuIr('/app')}>
        <div className="surgir flex flex-1 flex-col" data-testid="recuperacao-indisponivel">
          <Titulo rotulo="Recuperação de acesso" sub="Nesta demonstração, a recuperação com o kit de emergência ainda não está ligada.">
            Ainda não
            <br />
            <span className="tom">disponível.</span>
          </Titulo>
          <FalaDaLina pose="explicando">
            Trocou de celular, com a mesma conta Apple ou Google? Abra a Glina no aparelho novo e toque em <b>Já tenho acesso · Entrar</b>.
          </FalaDaLina>
          <div className="mt-auto pt-8">
            <button className="botao-secundario" onClick={() => voltarOuIr('/app')}>
              Voltar ao início
            </button>
          </div>
        </div>
      </Moldura>
    );
  }

  // 1 · Abrir o kit e criar a chave nova neste aparelho.
  if (!s) {
    const pedePin = !!kit && kitPedePin(kit) && !chaveDoKit;
    return (
      <Moldura voltar={() => voltarOuIr('/app')}>
        <div className="surgir flex flex-1 flex-col">
          <Titulo
            rotulo="Recuperação de acesso"
            sub="Use o seu kit de emergência. Ele cria uma chave nova neste aparelho; depois da confirmação da Glina e de uma espera de segurança, ela entra no lugar da perdida."
          >
            Perdeu o celular
            <br />
            <span className="tom">e a conta Apple ou Google?</span>
          </Titulo>

          {chaveDoKit ? (
            <div data-testid="kit-aberto">
              <Aviso tom="sucesso">Kit aberto. Agora, crie a chave nova deste aparelho.</Aviso>
            </div>
          ) : pedePin ? (
            <div>
              <label className="l-rotulo" htmlFor="kit-pin">
                PIN do kit
              </label>
              <input
                id="kit-pin"
                className="mt-2 w-full border-b-[1.5px] border-tinta bg-transparent py-2 text-[22px] tracking-[0.3em] outline-none"
                inputMode="numeric"
                autoComplete="off"
                maxLength={6}
                placeholder="••••••"
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                data-testid="kit-pin"
              />
              <button
                className="botao-secundario mt-4"
                disabled={!!ocupado || pin.length !== 6}
                onClick={() => agir('pin', async () => setChaveDoKit(await abrirKit(kit!, pin)))}
                data-testid="abrir-kit"
              >
                {ocupado === 'pin' ? <Carregando texto="Abrindo…" /> : 'Abrir o kit'}
              </button>
            </div>
          ) : (
            <div className="space-y-4" data-testid="kit-instrucoes">
              <FalaDaLina pose="explicando">
                Aponte a câmera do celular para o QR da folha do seu kit. Se você salvou o kit em PDF, toque no link dele.
              </FalaDaLina>
              <label className="block cursor-pointer text-[15.5px] text-tinta-suave underline underline-offset-4">
                Tenho o kit em arquivo (versão antiga)
                <input type="file" accept=".txt,text/plain" className="sr-only" onChange={(e) => lerArquivo(e.target.files?.[0])} data-testid="kit-arquivo" />
              </label>
            </div>
          )}

          {erro && (
            <div className="mt-4">
              <Aviso tom="erro">{erro}</Aviso>
            </div>
          )}
          <div className="mt-auto space-y-3 pt-8">
            <button
              className="botao-principal"
              disabled={!!ocupado || !chaveDoKit || disponivel === null}
              onClick={() => agir('pedir', () => pedirRecuperacao(chaveDoKit!, temBiometria, sessao))}
              data-testid="pedir-recuperacao"
            >
              {ocupado === 'pedir' ? <Carregando texto={temBiometria ? 'Confirme com o seu rosto…' : 'Criando a chave nova…'} /> : 'Criar minha chave nova'}
            </button>
          </div>
        </div>
      </Moldura>
    );
  }

  const aprovou = (p: string) => s.aprovacoes.includes(p as never);
  const minutos = s.segundosRestantes != null ? `${Math.floor(s.segundosRestantes / 60)}:${String(s.segundosRestantes % 60).padStart(2, '0')}` : null;

  if (s.estado === 'CONCLUIDA') {
    return (
      <Moldura>
        <div className="surgir flex flex-1 flex-col" data-testid="recuperacao-concluida">
          <Titulo rotulo="Recuperação de acesso" sub="A chave perdida foi removida e a nova entrou no lugar dela, na mesma operação. Mesma conta, mesmas cotas.">
            Acesso
            <br />
            <span className="tom">restaurado.</span>
          </Titulo>
          <FalaDaLina pose="ola">O aparelho perdido não abre mais a sua conta, nem com a sessão que estava aberta nele.</FalaDaLina>
          {erro && (
            <div className="mt-4">
              <Aviso tom="erro">{erro}</Aviso>
            </div>
          )}
          <div className="mt-auto pt-8">
            <button
              className="botao-principal"
              disabled={!!ocupado}
              onClick={() =>
                agir('entrar', async () => {
                  const p = recuperacaoPendente();
                  if (!p) throw new ErroApi('A chave nova não está neste navegador.', 409);
                  await entrarComChaveRecuperada(p);
                  router.push('/app/cotas' + (sessao ? `?s=${sessao}` : ''));
                })
              }
              data-testid="entrar-recuperado"
            >
              {ocupado ? <Carregando texto="Entrando…" /> : 'Ver minhas cotas'}
            </button>
          </div>
        </div>
      </Moldura>
    );
  }

  if (s.estado === 'CANCELADA') {
    return (
      <Moldura voltar={() => voltarOuIr('/app')}>
        <Titulo rotulo="Recuperação de acesso">
          Pedido
          <br />
          <span className="tom">cancelado.</span>
        </Titulo>
        <FalaDaLina pose="pensando">Uma chave da conta cancelou este pedido. Nada mudou na conta e as cotas foram liberadas.</FalaDaLina>
        <button
          className="botao-secundario mt-8"
          onClick={() => {
            esquecerRecuperacao();
            setS(null);
          }}
          data-testid="recuperacao-cancelada"
        >
          Começar de novo
        </button>
      </Moldura>
    );
  }

  // 2 · Confirmações e espera.
  const emEspera = s.estado === 'EM_ESPERA' || s.estado === 'EXECUTANDO';
  // A pessoa de confiança simulada só aparece no ensaio do palco (e nos pedidos do caminho antigo).
  const confiancaVisivel = !!s.pessoaDeConfiancaSimulada || s.fluxo === 'v1' || aprovou('confianca');
  const falta = Math.max(0, s.quorum - s.aprovacoes.length);
  return (
    <Moldura voltar={() => voltarOuIr('/app')}>
      <div className="surgir flex flex-1 flex-col" data-testid="recuperacao-andamento">
        <Titulo rotulo={`Recuperação · conta ${s.conta ?? ''}`}>
          {emEspera ? (
            <>
              Aprovado.
              <br />
              <span className="tom">Agora, a espera.</span>
            </>
          ) : falta === 1 && !aprovou('glina') ? (
            <>
              Falta a confirmação
              <br />
              <span className="tom">da Glina.</span>
            </>
          ) : (
            <>
              Faltam {falta}
              <br />
              <span className="tom">aprovações.</span>
            </>
          )}
        </Titulo>

        <ol>
          {s.fluxo !== 'v1' && (
            <Passo estado={aprovou('emergencia') ? 'feito' : 'agora'}>
              <span>
                Seu kit de emergência
                <span className="block text-[14px] text-tinta-suave">Confirmou o pedido neste aparelho.</span>
              </span>
            </Passo>
          )}
          <Passo estado={aprovou('glina') ? 'feito' : 'agora'}>
            <span>
              Verificação Glina
              <span className="block text-[14px] text-tinta-suave">Confere a sua identidade de novo antes de confirmar.</span>
            </span>
          </Passo>
          {confiancaVisivel && (
            <Passo estado={aprovou('confianca') ? 'feito' : 'depois'}>
              <span>
                Sua pessoa de confiança
                <span className="block text-[14px] text-tinta-suave">Aprova no aparelho dela. Aqui, simulada, só no ensaio.</span>
              </span>
            </Passo>
          )}
        </ol>

        {!emEspera && (
          <div className="mt-5 space-y-3">
            {!aprovou('glina') && (
              <button className="botao-principal" disabled={!!ocupado} onClick={() => agir('glina', () => verificarIdentidade(s.id))} data-testid="verificar-identidade">
                {ocupado === 'glina' ? <Carregando texto="Conferindo…" /> : 'Verificar minha identidade (simulado)'}
              </button>
            )}
            {confiancaVisivel && !aprovou('confianca') && (
              <button className="botao-secundario" disabled={!!ocupado} onClick={() => agir('confianca', () => simularPessoaDeConfianca(s.id))} data-testid="simular-confianca">
                {ocupado === 'confianca' ? <Carregando texto="Aprovando…" /> : 'Simular a aprovação da pessoa de confiança'}
              </button>
            )}
          </div>
        )}

        {emEspera && (
          <section className="l-escuro mt-6 p-4" data-testid="recuperacao-espera">
            <span className="l-rotulo text-pessego-300">{s.esperaDeTeste ? 'Espera de segurança · teste' : 'Espera de segurança'}</span>
            <p className="mt-1 font-numero text-[40px] tabular-nums text-creme-100" data-testid="contagem-recuperacao">
              {s.estado === 'EXECUTANDO' ? 'trocando…' : minutos}
            </p>
            <p className="mt-1 text-[15.5px] leading-snug text-creme-200">
              {s.esperaDeTeste
                ? `Espera de teste: ${textoEspera(s.esperaSegundos ?? 20)}, só neste ensaio; no produto, 72 horas. `
                : s.rede === 'simulada' && s.esperaSegundos
                  ? `Na demonstração, ${textoEspera(s.esperaSegundos)}; no produto, 72 horas. `
                  : ''}
              Enquanto isso, as cotas ficam bloqueadas: ninguém resgata. Se o pedido não for seu, qualquer aparelho da pessoa ainda conectado pode cancelar.
            </p>
            {s.travada && (
              <p className="mt-2 text-[15.5px] leading-snug text-creme-100" data-testid="recuperacao-travada">
                Estamos concluindo a troca. Avisaremos você.
              </p>
            )}
          </section>
        )}

        {erro && (
          <div className="mt-4">
            <Aviso tom="erro">{erro}</Aviso>
          </div>
        )}
      </div>
    </Moldura>
  );
}
