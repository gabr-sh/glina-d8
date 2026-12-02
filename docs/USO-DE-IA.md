# Declaração de uso de IA

Usamos ferramentas de IA generativa como apoio durante o desenvolvimento, com revisão e decisão humanas em todas as etapas.

| Ferramenta | Uso |
|---|---|
| Claude (Anthropic), via Claude Code | Discussão de arquitetura e revisão crítica do plano ("conselho de ideias"); escrita de partes do código (contrato, serviços de backend, telas, testes automatizados); redação de documentação; transcrição local do vídeo oficial do desafio para consulta. |

**O que foi decidido e validado por pessoas:** o conceito (fricção assimétrica), o escopo, a prova técnica no iPhone real (Bloco 1), a revisão e o merge de cada mudança, os testes com usuários da persona e o conteúdo do pitch.

**Como validamos o que a IA produziu:** todo código entra por Pull Request revisado; o CI roda 8 testes de contrato, 33 de backend e 10 de navegador, além do linter anti-jargão; os fluxos principais foram executados manualmente em iPhone.

Nenhum dado pessoal de participantes dos testes foi enviado a serviços de IA.
