// Navegadores embutidos (Instagram, Facebook, LinkedIn…) bloqueiam a criação de passkey.
// Medido no Bloco 1: Instagram bloqueia; WhatsApp funciona.
export function navegadorEmbutidoQueBloqueia(ua: string): string | null {
  if (/Instagram/i.test(ua)) return 'Instagram';
  if (/FBAN|FBAV|FB_IAB/i.test(ua)) return 'Facebook';
  if (/LinkedInApp/i.test(ua)) return 'LinkedIn';
  if (/\bLine\//i.test(ua)) return 'Line';
  if (/TikTok|musical_ly/i.test(ua)) return 'TikTok';
  return null;
}
