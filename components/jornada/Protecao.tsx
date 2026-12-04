'use client';

// "Proteja suas cotas" (Glina Recovery): as chaves da conta, a recuperação de emergência e o alerta
// quando alguém pede para recuperar a conta. Aparece na página "E se eu perder o celular?".

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Aviso, Carregando } from './pecas';
import { biometriaDisponivel, ErroApi } from '@/lib/cliente/acesso';
import { ativarRecuperacao, cadastrarOutroAparelho, cancelarRecuperacao, type EstadoProtecao } from '@/lib/cliente/protecao';

const PAPEL = {
  emergencia: { nome: 'Sua chave de emergência', detalhe: 'Um arquivo que só você guarda, longe do celular.' },
  confianca: { nome: 'Sua pessoa de confiança', detalhe: 'Alguém que você escolhe. Nesta demonstração, simulada.' },
  glina: { nome: 'Verificação Glina', detalhe: 'Só aprova depois de conferir a sua identidade de novo.' },
} as const;

export const textoEspera = (s: number) => (s >= 3600 ? `${Math.round(s / 3600)} h` : `${Math.max(1, Math.round(s / 60))} min`);

export function Protecao() {
  const [estado, setEstado] = useState<EstadoProtecao | null>(null);
  const [semSessao, setSemSessao] = useState(false);
  const [temBiometria, setTemBiometria] = useState(false);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [kit, setKit] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    const r = await fetch('/api/protecao', { cache: 'no-store' });
    if (r.status === 401) return setSemSessao(true);
    if (r.ok) setEstado(await r.json());
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    carregar();
    biometriaDisponivel().then(setTemBiometria);
  }, [carregar]);

  async function agir(nome: string, fn: () => Promise<unknown>) {
    setErro(null);
    setOcupado(nome);
    try {
      await fn();
      await carregar();
    } catch (e) {
      setErro(e instanceof ErroApi ? e.message : 'Não deu certo desta vez. Tente de novo.');
    } finally {
      setOcupado(null);
    }
  }

  if (semSessao) {
    return (
      <section className="mt-8 border-t-[1.5px] border-tinta pt-4" data-testid="protecao-sem-sessao">
        <h2 className="l-rotulo">Perdeu todas as suas chaves?</h2>
        <p className="mt-1 text-[17px] leading-snug text-tinta-suave">Se você ativou a recuperação de emergência, dá para recuperar o acesso à mesma conta, com as mesmas cotas.</p>
        <Link href="/app/recuperar" className="botao-principal mt-4" data-testid="ir-recuperar">
          Recuperar meu acesso
        </Link>
      </section>
    );
  }
  if (!estado) return null;

  const pedido = estado.pedidoEmAndamento;
  const r = estado.recuperacao;
  return (
    <div className="mt-8 space-y-6" data-testid="protecao">
      {pedido && (
        <section className="border-[1.5px] border-erro p-4" data-testid="alerta-recuperacao">
          <Aviso tom="erro">
            <b>Alguém pediu para recuperar o acesso a esta conta.</b>{' '}
            {pedido.estado === 'EM_ESPERA'
              ? `Suas cotas estão bloqueadas durante a espera (faltam ${textoEspera(pedido.segundosRestantes ?? 0)}).`
              : `Aprovações: ${pedido.aprovacoes.length} de ${pedido.quorum}.`}{' '}
            Se não foi você, cancele agora: este aparelho ainda é uma chave da conta.
          </Aviso>
          <button className="botao-principal coral mt-4" onClick={() => agir('cancelar', cancelarRecuperacao)} disabled={!!ocupado} data-testid="cancelar-recuperacao">
            {ocupado === 'cancelar' ? <Carregando texto="Cancelando…" /> : 'Não fui eu · Cancelar'}
          </button>
        </section>
      )}

      <section>
        <h2 className="l-rotulo">Chaves da sua conta</h2>
        <p className="mt-1 text-[15.5px] leading-snug text-tinta-suave">Cada uma abre a mesma conta, com as mesmas cotas. Com duas, perder uma não é problema.</p>
        <ul className="mt-2 border-t-[1.5px] border-tinta" data-testid="lista-chaves">
          {estado.dispositivos.map((d) => (
            <li key={d.indice} className="flex items-baseline justify-between border-b border-cacau-300 py-3 text-[16.5px]">
              <span>{d.rotulo}</span>
              <span className="text-[14px] text-tinta-suave">{d.principal ? 'principal' : `desde ${new Date(d.desde).toLocaleDateString('pt-BR')}`}</span>
            </li>
          ))}
        </ul>
        {estado.disponivel &&
          (temBiometria ? (
            <button
              className="botao-secundario mt-3"
              onClick={() => agir('aparelho', () => cadastrarOutroAparelho('Outro aparelho'))}
              disabled={!!ocupado}
              data-testid="cadastrar-aparelho"
            >
              {ocupado === 'aparelho' ? <Carregando texto="Confirme nos dois aparelhos…" /> : 'Cadastrar outro aparelho'}
            </button>
          ) : (
            <p className="mt-2 text-[14.5px] text-tinta-suave">Para cadastrar outro aparelho, abra a Glina num celular com rosto ou digital.</p>
          ))}
      </section>

      <section>
        <h2 className="l-rotulo">Recuperação de emergência</h2>
        {!estado.disponivel ? (
          <p className="mt-1 text-[15.5px] text-tinta-suave">Ainda não publicada nesta rede.</p>
        ) : r.ativa ? (
          <>
            <p className="mt-1 text-[15.5px] leading-snug text-tinta-suave" data-testid="recuperacao-ativa">
              Ativada. Se você perder todas as chaves, {r.quorum} destes 3 aprovam a troca, depois de {textoEspera(estado.esperaSegundos)} de espera
              {estado.rede === 'simulada' ? ' (no produto, 72 h)' : ''}. Nenhum deles consegue mover as suas cotas.
            </p>
            <ul className="mt-2 border-t-[1.5px] border-tinta">
              {r.guardioes.map((g) => (
                <li key={g.papel} className="border-b border-cacau-300 py-3">
                  <span className="text-[16.5px]">{PAPEL[g.papel].nome}</span>
                  <span className="block text-[14px] text-tinta-suave">{PAPEL[g.papel].detalhe}</span>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <>
            <p className="mt-1 text-[15.5px] leading-snug text-tinta-suave">
              Para o pior caso: perdeu o celular e também a conta Apple ou Google. Você escolhe 3 guardiões; 2 deles juntos podem trocar a sua chave
              perdida por uma nova, depois de uma espera em que as cotas ficam paradas e você pode cancelar. Nenhum guardião consegue resgatar por você.
            </p>
            <button className="botao-principal mt-4" onClick={() => agir('ativar', async () => setKit((await ativarRecuperacao()).kit))} disabled={!!ocupado} data-testid="ativar-recuperacao">
              {ocupado === 'ativar' ? <Carregando texto="Confirme com o seu rosto…" /> : 'Ativar recuperação de emergência'}
            </button>
          </>
        )}
        {kit && (
          <div className="l-escuro mt-4 p-4" data-testid="kit-emergencia">
            <p className="text-[15.5px] leading-snug text-creme-200">
              Esta é a sua <b>chave de emergência</b>. Salve o arquivo longe do celular. A Glina não tem uma cópia.
            </p>
            <a
              className="botao-principal claro mt-3"
              href={'data:text/plain;charset=utf-8,' + encodeURIComponent(kit)}
              download="kit-de-emergencia-glina.txt"
              data-testid="baixar-kit"
            >
              Baixar o kit de emergência
            </a>
          </div>
        )}
      </section>

      {erro && <Aviso tom="erro">{erro}</Aviso>}
    </div>
  );
}

/** Aviso no Início quando alguém pede para recuperar a conta: quem ainda tem acesso vê e cancela. */
export function AlertaRecuperacao() {
  const [pedido, setPedido] = useState<EstadoProtecao['pedidoEmAndamento']>(null);
  useEffect(() => {
    fetch('/api/protecao', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((e: EstadoProtecao | null) => setPedido(e?.pedidoEmAndamento ?? null))
      .catch(() => {});
  }, []);
  if (!pedido) return null;
  return (
    <Link href="/app/acesso" className="mb-6 block border-[1.5px] border-erro p-4" data-testid="alerta-recuperacao-inicio">
      <Aviso tom="erro">
        <b>Pedido de recuperação da sua conta em andamento.</b> {pedido.cotasBloqueadas ? 'Suas cotas estão bloqueadas durante a espera. ' : ''}Não foi você? Toque
        aqui para cancelar.
      </Aviso>
    </Link>
  );
}
