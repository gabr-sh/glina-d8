import { describe, it, expect } from 'vitest';
import { EMAIL_DE_TESTE, normalizarEmail } from '@/lib/emailDeTeste';

// A mesma regra roda no app (enquanto a pessoa digita) e no servidor (no registro).
// Se alguém afrouxar ou apertar a regex, este teste avisa antes do jurado.
describe('e-mail do acesso de teste', () => {
  it('aceita qualquer provedor e recusa o que não tem cara de e-mail', () => {
    for (const ok of ['jurado@gmail.com', 'Jurado.Teste@hotmail.com', 'ana+glina@empresa.com.br', 'x@glina.tech']) {
      expect(EMAIL_DE_TESTE.test(normalizarEmail(ok)), ok).toBe(true);
    }
    for (const ruim of ['', 'jurado', 'jurado@', 'jurado@hotmail', '@gmail.com', 'a b@gmail.com', 'a@-x.com', `${'a'.repeat(65)}@gmail.com`]) {
      expect(EMAIL_DE_TESTE.test(ruim), ruim).toBe(false);
    }
    expect(normalizarEmail('  Ana@Exemplo.COM ')).toBe('ana@exemplo.com');
  });
});
