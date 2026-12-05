'use client';

// "Perdi meu celular" (Glina Recovery, camada de emergência). A pessoa cria uma chave nova neste
// aparelho; 2 de 3 guardiões aprovam; depois da espera (com as cotas bloqueadas) a chave perdida
// sai e a nova entra. Mesma conta, mesmo endereço, mesmas cotas.

import { voltarOuIr } from '@/components/BotaoVoltar';
import { useCallback, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { FalaDaLina } from '@/components/Lina';
import { Aviso, Carregando, Moldura, Passo, Titulo } from './pecas';
import { textoEspera } from './Protecao';
import { biometriaDisponivel, ErroApi, lerAcesso } from '@/lib/cliente/acesso';
import {
  consultarRecuperacao,
  entrarComChaveRecuperada,
  esquecerRecuperacao,
  pedirRecuperacao,
  recuperacaoPendente,
  simularPessoaDeConfianca,
  verificarIdentidade,
  type SituacaoRecuperacao,
} from '@/lib/cliente/protecao';

export function Recuperacao() {
  const router = useRouter();
  const sessao = useSearchParams().get('s');
  const [ident, setIdent] = useState('');
  const [temBiometria, setTemBiometria] = useState(false);
  const [s, setS] = useState<SituacaoRecuperacao | null>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    biometriaDisponivel().then(setTemBiometria);
    const pendente = recuperacaoPendente();
    if (pendente) consultarRecuperacao(pendente.id).then(setS, () => esquecerRecuperacao());
    // Demonstração no mesmo navegador: sugere o e-mail do último acesso por e-mail.
    const a = lerAcesso();
    if (a?.tipo === 'local' && a.email) setIdent(a.email);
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
      setErro(e instanceof ErroApi ? e.message : 'Não deu certo desta vez. Tente de novo.');
    } finally {
      setOcupado(null);
    }
  }

  // 1 · Qual é a conta + chave nova neste aparelho.
  if (!s) {
    return (
      <Moldura voltar={() => voltarOuIr('/app')}>
        <div className="surgir flex flex-1 flex-col">
          <Titulo rotulo="Recuperação de acesso" sub="Você vai criar uma chave nova neste aparelho. Seus guardiões aprovam a troca e, depois de uma espera, ela substitui a chave perdida.">
            Perdeu todas
            <br />
            <span className="tom">as suas chaves?</span>
          </Titulo>
          <label className="l-rotulo" htmlFor="ident">
            E-mail de teste ou endereço da conta
          </label>
          <input
            id="ident"
            className="mt-2 w-full border-b-[1.5px] border-tinta bg-transparent py-2 text-[18px] outline-none"
            placeholder="nome@exemplo.com ou 0x…"
            value={ident}
            onChange={(e) => setIdent(e.target.value)}
            autoComplete="off"
            data-testid="recuperar-conta"
          />
          {erro && (
            <div className="mt-4">
              <Aviso tom="erro">{erro}</Aviso>
            </div>
          )}
          <div className="mt-auto space-y-3 pt-8">
            <button
              className="botao-principal"
              disabled={!!ocupado || !ident.trim()}
              onClick={() => agir('pedir', () => pedirRecuperacao(ident, temBiometria, sessao))}
              data-testid="pedir-recuperacao"
            >
              {ocupado ? <Carregando texto={temBiometria ? 'Confirme com o seu rosto…' : 'Criando a chave nova…'} /> : 'Criar minha chave nova'}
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

  // 2 · Guardiões e espera.
  const emEspera = s.estado === 'EM_ESPERA' || s.estado === 'EXECUTANDO';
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
          ) : (
            <>
              Faltam {Math.max(0, s.quorum - s.aprovacoes.length)}
              <br />
              <span className="tom">aprovações.</span>
            </>
          )}
        </Titulo>

        <ol>
          <Passo estado={aprovou('glina') ? 'feito' : 'agora'}>
            <span>
              Verificação Glina
              <span className="block text-[14px] text-tinta-suave">Confere a sua identidade de novo antes de aprovar.</span>
            </span>
          </Passo>
          <Passo estado={aprovou('confianca') ? 'feito' : 'agora'}>
            <span>
              Sua pessoa de confiança
              <span className="block text-[14px] text-tinta-suave">Aprova no aparelho dela. Aqui, simulada.</span>
            </span>
          </Passo>
          <Passo estado={aprovou('emergencia') ? 'feito' : 'depois'}>
            <span>
              Sua chave de emergência
              <span className="block text-[14px] text-tinta-suave">Opcional: 2 de 3 bastam.</span>
            </span>
          </Passo>
        </ol>

        {!emEspera && (
          <div className="mt-5 space-y-3">
            {!aprovou('glina') && (
              <button className="botao-principal" disabled={!!ocupado} onClick={() => agir('glina', () => verificarIdentidade(s.id))} data-testid="verificar-identidade">
                {ocupado === 'glina' ? <Carregando texto="Conferindo…" /> : 'Verificar minha identidade (simulado)'}
              </button>
            )}
            {!aprovou('confianca') && (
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
