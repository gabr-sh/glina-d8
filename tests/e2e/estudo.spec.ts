// "Testado com pessoas": a seção aparece com os participantes de data/estudo.json, cada um com o
// tempo do recibo, os vídeos publicados e a linha do tempo que leva o vídeo até o momento escolhido.

import { test, expect } from '@playwright/test';
import estudo from '../../data/estudo.json';

type P = { codigo: string; videos: { src: string; eventos?: { t: number }[] }[] };
const PARTICIPANTES = (estudo as unknown as { participantes: P[] }).participantes;

test('a seção mostra cada participante, com vídeo e linha do tempo', async ({ page, request }) => {
  await page.goto('/');
  const secao = page.getByTestId('estudo');
  await secao.scrollIntoViewIfNeeded();
  await expect(secao).toBeVisible();
  await expect(page.locator('nav a[href="#pessoas"]')).toBeVisible();

  // Números saem do JSON: 4 pessoas, 4 chegaram ao recibo.
  await expect(page.getByTestId('estudo-numeros')).toContainText(`${PARTICIPANTES.length}/${PARTICIPANTES.length}`);

  for (const p of PARTICIPANTES) {
    await page.getByTestId(`participante-${p.codigo}`).click();
    await expect(page.getByTestId(`participante-${p.codigo}`)).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByTestId('estudo-video')).toHaveAttribute('src', p.videos[0].src);
    if (p.videos[0].eventos?.length) {
      // O roteiro mostra todos os momentos do vídeo, cada um numa linha.
      await expect(page.getByTestId('estudo-eventos').locator('li')).toHaveCount(p.videos[0].eventos.length);
    }
    // Todo vídeo e pôster citado existe em public/.
    for (const v of p.videos) {
      expect((await request.head(v.src)).status(), v.src).toBe(200);
    }
  }

  // P2: o recibo de 75,7 s aparece na ficha.
  await page.getByTestId('participante-P2').click();
  await expect(secao).toContainText('75,7 s');

  // A barra do placar abre a pessoa.
  await page.getByTestId('placar-P1').click();
  await expect(page.getByTestId('participante-P1')).toHaveAttribute('aria-selected', 'true');

  // Abrir um aprendizado e tocar na prova leva o vídeo até o momento.
  await page.getByRole('button', { name: /O Pix pendente não se perdeu/ }).click();
  await page.getByRole('button', { name: /P3\s*0:12/ }).click();
  await expect(page.getByTestId('participante-P3')).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByTestId('estudo-video')).toHaveAttribute('src', '/estudo/p3-tela-1.mp4');
  await expect(page.getByTestId('estudo-legenda')).toContainText('ainda não foi paga');

  // Tocar num momento do roteiro leva o vídeo até ele e abre a fala.
  await page.getByTestId('participante-P1').click();
  await page.getByTestId('estudo-eventos').getByRole('button', { name: /0:46/ }).click();
  await expect(page.getByTestId('estudo-legenda')).toContainText('939');
});
