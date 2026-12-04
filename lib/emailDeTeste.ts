// Formato do e-mail de teste, num lugar só: o app valida enquanto a pessoa digita e o servidor
// valida de novo no registro. Antes eram duas cópias da mesma regex, uma em cada lado.
//
// Aceita qualquer endereço com cara de e-mail (nome@dominio.tld). Nada é enviado, então não há
// confirmação de posse: o e-mail é só o nome da conta de teste. Limites de tamanho da RFC 5321
// (64 antes do @, 254 no total) para não aceitar lixo gigante no banco.
export const EMAIL_DE_TESTE =
  /^(?=.{3,254}$)[a-z0-9._%+-]{1,64}@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*\.[a-z]{2,24}$/i;

export const normalizarEmail = (email: string) => email.trim().toLowerCase();
