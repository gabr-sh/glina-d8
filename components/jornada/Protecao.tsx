'use client';

// "Proteja suas cotas" (Glina Recovery): as chaves da conta, o kit de emergência e o alerta quando
// alguém pede para recuperar a conta. Aparece na página "E se eu perder o celular?".
//
// O kit é uma folha para imprimir ou salvar em PDF, com um QR e nenhum código legível: o QR é um link
// para "Perdi meu celular" com a chave do kit depois do # (lib/cliente/kit.ts). A Glina não guarda cópia.

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import QRCode from 'qrcode';
import { Aviso, Carregando } from './pecas';
import { Qr } from '@/components/Qr';
import { biometriaDisponivel, ErroApi } from '@/lib/cliente/acesso';
import { pinValido } from '@/lib/cliente/kit';
import { ativarRecuperacao, cadastrarOutroAparelho, cancelarRecuperacao, type EstadoProtecao } from '@/lib/cliente/protecao';

const PAPEL = {
  emergencia: { nome: 'Seu kit de emergência', detalhe: 'A folha que só você guarda, impressa ou em PDF, longe do celular.' },
  confianca: { nome: 'Sua pessoa de confiança', detalhe: 'Alguém que você escolhe. Nesta demonstração, simulada só no ensaio do palco.' },
  glina: { nome: 'Verificação Glina', detalhe: 'Só confirma depois de conferir a sua identidade de novo.' },
} as const;

const TEXTO_FOLHA = 'Guarde esta folha. Se perder o celular, ela devolve o acesso às suas cotas, junto com a confirmação da Glina. Sozinha, ela não move nada.';

export const textoEspera = (s: number) => (s >= 3600 ? `${Math.round(s / 3600)} h` : s < 60 ? `${s} s` : `${Math.round(s / 60)} min`);

export function Protecao() {
  const [estado, setEstado] = useState<EstadoProtecao | null>(null);
  const [semSessao, setSemSessao] = useState(false);
  const [temBiometria, setTemBiometria] = useState(false);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [kit, setKit] = useState<{ link: string; comPin: boolean } | null>(null);
  const [pin, setPin] = useState('');

  const carregar = useCallback(async () => {
    const r = await fetch('/api/protecao', { cache: 'no-store' });
    if (r.status === 401) return setSemSessao(true);
    if (r.ok) setEstado(await r.json());
  }, []);

  useEffect(() => {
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
        <p className="mt-1 text-[17px] leading-snug text-tinta-suave">Se você criou o kit de emergência, dá para recuperar o acesso à mesma conta, com as mesmas cotas.</p>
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
              ? `Suas cotas estão bloqueadas durante a espera (faltam ${textoEspera(pedido.segundosRestantes ?? 0)}${pedido.esperaDeTeste ? ', espera de teste' : ''}).`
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

      <section id="kit" className="scroll-mt-6">
        <h2 className="l-rotulo">Kit de emergência</h2>
        {!estado.disponivel ? (
          <p className="mt-1 text-[15.5px] text-tinta-suave">Ainda não disponível nesta demonstração.</p>
        ) : r.ativa ? (
          <>
            <p className="mt-1 text-[15.5px] leading-snug text-tinta-suave" data-testid="recuperacao-ativa">
              Seu kit está ativo. Se você perder o celular e a conta Apple ou Google, ele devolve o acesso à mesma conta, com as mesmas cotas, junto com a
              confirmação da Glina, depois de {textoEspera(estado.esperaSegundos)} de espera{estado.rede === 'simulada' ? ' (no produto, 72 h)' : ''}. Ninguém
              consegue mexer nas suas cotas sozinho, nem a Glina.
            </p>
            <ul className="mt-2 border-t-[1.5px] border-tinta">
              {r.guardioes.map((g) => (
                <li key={g.papel} className="border-b border-cacau-300 py-3">
                  <span className="text-[16.5px]">{PAPEL[g.papel].nome}</span>
                  <span className="block text-[14px] text-tinta-suave">{PAPEL[g.papel].detalhe}</span>
                </li>
              ))}
            </ul>
            {!kit && (
              <>
                <p className="mt-4 text-[15.5px] leading-snug text-tinta-suave">Perdeu a folha ou quer trocar o PIN? Crie um kit novo: o anterior deixa de valer.</p>
                <CampoPin pin={pin} setPin={setPin} />
                <button
                  className="botao-secundario mt-3"
                  onClick={() => agir('ativar', async () => setKit(await ativarRecuperacao(pin)))}
                  disabled={!!ocupado || (pin !== '' && !pinValido(pin))}
                  data-testid="gerar-kit-novo"
                >
                  {ocupado === 'ativar' ? <Carregando texto="Confirme com o seu rosto…" /> : 'Gerar o kit novo'}
                </button>
              </>
            )}
          </>
        ) : (
          <>
            <p className="mt-1 text-[15.5px] leading-snug text-tinta-suave">
              Para o pior caso: perdeu o celular e também a conta Apple ou Google. O kit é uma folha, impressa ou em PDF, que você guarda longe do celular.
              Com ele e a confirmação da Glina, você volta à mesma conta, com as mesmas cotas, depois de uma espera em que dá para cancelar. Sozinho, ele não
              move nada.
            </p>
            <CampoPin pin={pin} setPin={setPin} />
            <button
              className="botao-principal mt-4"
              onClick={() => agir('ativar', async () => setKit(await ativarRecuperacao(pin)))}
              disabled={!!ocupado || (pin !== '' && !pinValido(pin))}
              data-testid="ativar-recuperacao"
            >
              {ocupado === 'ativar' ? <Carregando texto="Confirme com o seu rosto…" /> : 'Criar meu kit'}
            </button>
          </>
        )}
        {kit && <FolhaDoKit link={kit.link} comPin={kit.comPin} />}
      </section>

      {erro && <Aviso tom="erro">{erro}</Aviso>}
    </div>
  );
}

/** PIN opcional do kit: com ele, quem achar a folha perdida não abre o kit. */
function CampoPin({ pin, setPin }: { pin: string; setPin: (p: string) => void }) {
  return (
    <div className="mt-4">
      <label className="l-rotulo" htmlFor="pin-kit">
        PIN de 6 números · opcional
      </label>
      <input
        id="pin-kit"
        className="mt-2 w-full border-b-[1.5px] border-tinta bg-transparent py-2 text-[20px] tracking-[0.3em] outline-none"
        inputMode="numeric"
        autoComplete="off"
        maxLength={6}
        placeholder="••••••"
        value={pin}
        onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
        data-testid="pin-kit"
      />
      <p className="mt-1 text-[14px] text-tinta-suave">Com PIN, quem achar a folha não usa o kit. Sem ele, guarde a folha num lugar seguro.</p>
    </div>
  );
}

/** A folha do kit: o QR (que abre "Perdi meu celular" já com o kit) e o botão de imprimir ou salvar em PDF. */
function FolhaDoKit({ link, comPin }: { link: string; comPin: boolean }) {
  return (
    <div className="l-escuro mt-4 p-4" data-testid="kit-emergencia" data-kit-link={link}>
      <p className="text-[15.5px] leading-snug text-creme-200">{TEXTO_FOLHA}</p>
      <div className="mt-4 flex justify-center">
        <Qr texto={link} tamanho={210} rotulo="QR do seu kit de emergência" />
      </div>
      <p className="mt-3 text-[14.5px] leading-snug text-creme-200">
        {comPin ? 'Protegido pelo PIN que você escolheu: sem ele, o kit não abre.' : 'Sem PIN: guarde a folha num lugar seguro.'} A Glina não guarda uma cópia.
      </p>
      <button className="botao-principal claro mt-3" onClick={() => imprimirKit(link, comPin)} data-testid="imprimir-kit">
        Imprimir ou salvar em PDF
      </button>
    </div>
  );
}

/** Abre a folha do kit numa janela própria e chama a impressão (dali dá para salvar em PDF). */
async function imprimirKit(link: string, comPin: boolean) {
  // A janela abre já no toque (antes de qualquer espera), senão o navegador a bloqueia.
  const janela = window.open('', '_blank');
  if (!janela) return;
  const qr = await QRCode.toString(link, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' });
  const data = new Date().toLocaleDateString('pt-BR');
  janela.document.write(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Kit de emergência Glina</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>
  body{font-family:Georgia,serif;color:#241f1b;max-width:520px;margin:40px auto;padding:0 24px;line-height:1.45}
  h1{font-family:Helvetica,Arial,sans-serif;font-size:26px;margin:0 0 4px}
  .rotulo{font-family:Helvetica,Arial,sans-serif;font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:#5c5650}
  .qr{width:260px;height:260px;margin:24px auto}
  .qr svg{width:100%;height:100%}
  a{color:#7e6443}
  .pe{margin-top:32px;font-size:13px;color:#5c5650;border-top:1px solid #cfc7b8;padding-top:12px}
</style></head><body>
<div class="rotulo">Glina · kit de emergência</div>
<h1>Guarde esta folha.</h1>
<p>${TEXTO_FOLHA}</p>
<div class="qr">${qr}</div>
<p><b>Perdeu o celular?</b> No aparelho novo, aponte a câmera para o QR. Ou, se esta folha estiver salva em PDF, toque em <a href="${link}">abrir o kit</a>.</p>
<p>${comPin ? 'O kit pede o PIN de 6 números que você escolheu.' : 'Este kit não tem PIN: guarde a folha num lugar seguro.'} Se perder a folha, crie um kit novo no app: este deixa de valer.</p>
<div class="pe">Criado em ${data}. Demonstração do Hacklab Glina 2026: valores e cotas fictícios.</div>
<script>window.onload=function(){setTimeout(function(){window.print()},300)}</script>
</body></html>`);
  janela.document.close();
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
