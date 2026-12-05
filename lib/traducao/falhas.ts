// "Tente quebrar": as falhas, seus roteiros (problema → defesa → resultado) e as telas do celular.
export const FALHAS: Record<string, string> = {
  "O problema": "The problem",
  "A defesa": "The defense",
  "O resultado": "The result",
  "Resolvido e testado": "Solved and tested",
  "Fora do escopo": "Out of scope",
  "Parcial: veja o que falta": "Partial: see what’s missing",

  // Jornada base
  "Toca em Confirmar com o rosto": "Taps Confirm with face",
  "texto em português assinado com a passkey": "plain-language text signed with the passkey",
  "O investidor lê o pedido em português e confirma com o rosto. Até aqui, tudo normal.":
    "The investor reads the order in plain language and confirms with their face. So far, all normal.",
  "O servidor confere que a assinatura é do investidor e que vale exatamente para o texto que apareceu na tela.":
    "The server checks that the signature is the investor’s and that it covers exactly the text shown on screen.",
  "cobrança Pix": "Pix charge",
  "Cobrança Pix gerada": "Pix charge created",
  "txid + prazo de validade": "txid + expiry",
  "A Glina pede ao banco uma cobrança Pix com valor fixo e prazo para pagar.":
    "Glina asks the bank for a Pix charge with a fixed amount and a payment deadline.",
  "Pix confirmado": "Pix confirmed",
  "O aviso do banco é autêntico: o pedido passa para PAGO. O dinheiro chegou.":
    "The bank’s notice is authentic: the order moves to PAID. The money arrived.",
  "Emissão reivindicada": "Issuance claimed",
  "PAGO → EMITINDO, só um processo consegue": "PAID → ISSUING, only one process can",
  "O servidor \"reserva\" a emissão: só um processo consegue passar o pedido de PAGO para EMITINDO.":
    "The server “reserves” the issuance: only one process can move the order from PAID to ISSUING.",
  "⛓ cotas": "⛓ shares",
  "aprova a conta e emite numa transação só": "approves the account and issues in a single transaction",
  "As cotas são gravadas no registro público numa transação só. A taxa de rede é paga pela Glina.":
    "The shares are written to the public ledger in a single transaction. Glina pays the network fee.",
  "Recibo pronto": "Receipt ready",
  "EMITINDO → CONCLUIDO · link auditável": "ISSUING → COMPLETED · auditable link",
  "Resultado: recibo pronto, com uma única emissão e um link público para qualquer pessoa conferir.":
    "Result: receipt ready, with a single issuance and a public link anyone can check.",
  "18,41 cotas": "18.41 shares",

  // Webhook repetido
  "Webhook repetido": "Repeated webhook",
  "E se o banco avisar o mesmo pagamento duas vezes, ao mesmo tempo?": "What if the bank reports the same payment twice, at the same time?",
  "aviso 1": "notice 1",
  "aviso 2 (igual)": "notice 2 (same)",
  "Aviso 1: autêntico": "Notice 1: authentic",
  "HMAC confere · endToEndId novo": "HMAC matches · new endToEndId",
  "O banco avisa que o Pix foi pago. A assinatura do aviso confere.": "The bank reports the Pix was paid. The notice’s signature matches.",
  "Aviso 2: o mesmo pagamento": "Notice 2: the same payment",
  "Problema: o banco manda o mesmo aviso de novo, ao mesmo tempo. Sem proteção, isso viraria cotas em dobro.":
    "Problem: the bank sends the same notice again, at the same time. Without protection, that would mean double shares.",
  "Repetido: descartado": "Repeated: discarded",
  "endToEndId é chave única no banco de dados": "endToEndId is a unique key in the database",
  "Defesa: o identificador do Pix é chave única no banco de dados. O segundo aviso bate nessa chave e é descartado.":
    "Defense: the Pix identifier is a unique key in the database. The second notice hits that key and is discarded.",
  "Suas cotas chegaram.": "Your shares arrived.",
  "A pessoa não vê nada de diferente: um Pix, um recibo, uma emissão.": "The person sees nothing different: one Pix, one receipt, one issuance.",
  "Cada entrega é gravada com o endToEndId do Pix como chave única: a segunda bate na chave e vira \"repetido\".":
    "Each delivery is stored with the Pix endToEndId as a unique key: the second hits the key and becomes “repeated”.",
  "A passagem PAGO → EMITINDO é um UPDATE condicional: só um processo consegue reivindicar a emissão.":
    "The PAID → ISSUING step is a conditional UPDATE: only one process can claim the issuance.",
  "O próprio contrato recusa emitir duas vezes para o mesmo pagamento (segunda linha de defesa, na rede).":
    "The contract itself refuses to issue twice for the same payment (second line of defense, on the network).",
  "dez entregas simultâneas do mesmo evento + dez tentativas de emissão em paralelo → uma emissão":
    "ten simultaneous deliveries of the same event + ten parallel issuance attempts → one issuance",

  // Fora de ordem
  "Webhook fora de ordem": "Out-of-order webhook",
  "E se um reenvio antigo chegar antes do aviso original?": "What if an old resend arrives before the original notice?",
  "O reenvio chega primeiro": "The resend arrives first",
  "é autêntico: processado": "it’s authentic: processed",
  "Problema: a rede do banco atrasa e um reenvio chega antes do aviso original.": "Problem: the bank’s network lags and a resend arrives before the original notice.",
  "O reenvio é autêntico, então vale: o pedido passa para PAGO.": "The resend is authentic, so it counts: the order moves to PAID.",
  "O original chega depois: ignorado": "The original arrives later: ignored",
  "Defesa: quando o original chega, aquele Pix já foi usado. O aviso é ignorado: o que conta é o pagamento, não a ordem de chegada.":
    "Defense: when the original arrives, that Pix was already used. The notice is ignored: what counts is the payment, not the arrival order.",
  "A ordem de chegada não muda o resultado.": "The arrival order doesn’t change the result.",
  "A idempotência é pelo identificador do pagamento, não pela ordem ou pelo horário de chegada.":
    "Idempotency is keyed on the payment identifier, not on arrival order or time.",
  "Transições só andam para frente: um evento velho não volta o pedido de estado.": "Transitions only move forward: an old event doesn’t roll the order back.",
  "webhook fora de ordem (reenvio chega antes do original) → uma emissão": "out-of-order webhook (resend arrives before the original) → one issuance",

  // Forjado
  "Webhook forjado": "Forged webhook",
  "E se alguém mandar um \"pagamento confirmado\" falso?": "What if someone sends a fake “payment confirmed”?",
  "Aviso falso de pagamento": "Fake payment notice",
  "“pago” falso": "fake “paid”",
  "assinatura HMAC não confere": "HMAC signature doesn’t match",
  "Problema: alguém se passa pelo banco e manda um \"pagamento confirmado\" que não aconteceu.":
    "Problem: someone impersonates the bank and sends a “payment confirmed” that never happened.",
  "Recusado com 401": "Refused with 401",
  "HTTP 401 · nada muda": "HTTP 401 · nothing changes",
  "Defesa: todo aviso do banco vem assinado com um segredo e com horário. A assinatura não confere, então o aviso é recusado.":
    "Defense: every bank notice is signed with a secret and a timestamp. The signature doesn’t match, so the notice is refused.",
  "Pedido continua aguardando": "Order keeps waiting",
  "Resultado: o pedido segue esperando o Pix de verdade. Nenhuma cota sai sem um aviso autêntico.":
    "Result: the order keeps waiting for the real Pix. No share goes out without an authentic notice.",
  "Quase": "Almost",
  "lá…": "there…",
  "Ainda não recebemos a confirmação do Pix.": "We haven’t received the Pix confirmation yet.",
  "Todo webhook é assinado (HMAC com segredo compartilhado com o banco) e tem carimbo de tempo: assinatura inválida, adulterada ou antiga recebe 401.":
    "Every webhook is signed (HMAC with a secret shared with the bank) and timestamped: an invalid, tampered or stale signature gets 401.",
  "Nenhuma cota é emitida sem um aviso autêntico do banco.": "No share is issued without an authentic notice from the bank.",
  "webhook falso (assinatura inválida) → 401 e nada muda": "fake webhook (invalid signature) → 401 and nothing changes",
  "assinatura do webhook: válida, forjada, adulterada e antiga": "webhook signature: valid, forged, tampered and stale",

  // Valor divergente
  "Valor divergente": "Mismatched amount",
  "E se o Pix vier com R$ 0,01 a mais?": "What if the Pix comes with R$ 0.01 extra?",
  "R$ 1.000,01": "R$ 1,000.01",
  "valor ≠": "amount ≠",
  "R$ 1.000,01 ≠ R$ 1.000,00": "R$ 1,000.01 ≠ R$ 1,000.00",
  "Problema: o Pix chega com R$ 0,01 a mais do que o combinado.": "Problem: the Pix arrives with R$ 0.01 more than agreed.",
  "Emissão travada": "Issuance blocked",
  "AGUARDANDO_PAGAMENTO → VALOR_DIVERGENTE": "AWAITING_PAYMENT → AMOUNT_MISMATCH",
  "Defesa: a cobrança tem valor fixo. Qualquer diferença trava a emissão; nunca existem cotas \"aproximadas\".":
    "Defense: the charge has a fixed amount. Any difference blocks the issuance; there are never “approximate” shares.",
  "Devolução do Pix": "Pix refund",
  "O dinheiro volta para a conta de quem pagou.": "The money goes back to the payer’s account.",
  "App explica e oferece tentar de novo": "App explains and offers to try again",
  "“O valor pago foi diferente”": "“The amount paid was different”",
  "Resultado: o app conta o que aconteceu, sem esconder, e oferece pagar de novo com o valor certo.":
    "Result: the app says what happened, hiding nothing, and offers to pay again with the right amount.",
  "O valor pago foi diferente.": "The amount paid was different.",
  "Devolvemos o Pix.": "We refunded the Pix.",
  "Para sua segurança, só registramos cotas quando o valor é exatamente o combinado.": "For your safety, we only record shares when the amount is exactly the agreed one.",
  "A cobrança tem valor fixo; qualquer diferença vira devolução, nunca cotas \"aproximadas\".": "The charge has a fixed amount; any difference becomes a refund, never “approximate” shares.",
  "O app explica o que aconteceu e oferece tentar de novo.": "The app explains what happened and offers to try again.",
  "valor incorreto → VALOR_DIVERGENTE com devolução, nenhuma cota": "wrong amount → AMOUNT_MISMATCH with refund, no shares",

  // Pagamento não confirmado
  "Pagamento não confirmado": "Payment not confirmed",
  "E se o banco nunca confirmar o Pix?": "What if the bank never confirms the Pix?",
  "nenhum webhook enviado": "no webhook sent",
  "Problema: o banco recusa o pagamento e nunca avisa a Glina.": "Problem: the bank refuses the payment and never notifies Glina.",
  "Continua aguardando": "Keeps waiting",
  "nunca há sucesso sem confirmação": "never success without confirmation",
  "Defesa: sem aviso do banco não existe sucesso. O pedido segue aguardando, e a cobrança vence sozinha no prazo.":
    "Defense: without the bank’s notice there is no success. The order keeps waiting, and the charge expires on its own.",
  "App mostra a verdade": "App tells the truth",
  "estado real": "real state",
  "“Ainda não recebemos a confirmação”": "“We haven’t received the confirmation yet”",
  "Resultado: o app mostra \"ainda não recebemos a confirmação\", nunca um sucesso falso.": "Result: the app shows “we haven’t received the confirmation yet”, never a fake success.",
  "Sucesso só existe depois da emissão: a tela do app depende do estado do servidor, não do clique.":
    "Success only exists after issuance: the app screen depends on the server state, not on the click.",
  "A cobrança tem prazo: se vencer, expira e nada é cobrado.": "The charge has a deadline: if it lapses, it expires and nothing is charged.",
  "pagamento não confirmado (banco recusa) → continua aguardando, sem sucesso": "payment not confirmed (bank refuses) → keeps waiting, no success",
  "sucesso só existe depois da emissão": "success only exists after issuance",

  // Cobrança vencida
  "Cobrança vencida": "Expired charge",
  "E se o Pix for pago depois do prazo?": "What if the Pix is paid after the deadline?",
  "Prazo acabou: EXPIRADO": "Deadline passed: EXPIRED",
  "AGUARDANDO_PAGAMENTO → EXPIRADO": "AWAITING_PAYMENT → EXPIRED",
  "O prazo da cobrança acaba e o pedido vira EXPIRADO, um estado final que não volta atrás.": "The charge deadline ends and the order becomes EXPIRED, a final state with no way back.",
  "Pix atrasado": "Late Pix",
  "Pix tardio chega": "Late Pix arrives",
  "cobrança já expirada": "charge already expired",
  "Problema: mesmo assim, a pessoa paga o código vencido.": "Problem: the person pays the expired code anyway.",
  "Pix devolvido": "Pix refunded",
  "Troca não saiu na rede": "Swap did not go through on the network",
  "Troca parada para revisão": "Swap paused for review",
  "várias falhas seguidas · a Glina conclui e avisa o titular": "several failures in a row · Glina finishes it and notifies the holder",
  "Estamos concluindo a troca. Avisaremos você.": "We are finishing the swap. We will let you know.",
  "A recuperação já está sendo concluída. Não dá mais para cancelar.": "The recovery is already being completed. It can no longer be canceled.",
  "Defesa: o pagamento atrasado é registrado e devolvido. Nenhuma cota sai de um pedido expirado.": "Defense: the late payment is recorded and refunded. No share comes out of an expired order.",
  "App: nada foi cobrado": "App: nothing was charged",
  "“O Pix expirou”": "“The Pix expired”",
  "Resultado: o app avisa que o Pix expirou, que nada foi cobrado e que dá para gerar outro com o mesmo valor.":
    "Result: the app says the Pix expired, nothing was charged and another one can be created with the same amount.",
  "O Pix expirou.": "The Pix expired.",
  "Nada foi cobrado.": "Nothing was charged.",
  "O código vale por alguns minutos. Gere outro quando quiser: o valor continua o mesmo.": "The code is valid for a few minutes. Create another whenever you like: the amount stays the same.",
  "Estados separados para cobrança, confirmação, emissão e recibo: vencer é um estado final explícito.":
    "Separate states for charge, confirmation, issuance and receipt: expiring is an explicit final state.",
  "Pagamento depois do vencimento é registrado e devolvido.": "Payment after expiry is recorded and refunded.",

  // Rede indisponível
  "Rede indisponível": "Network unavailable",
  "E se a blockchain sair do ar depois do Pix pago?": "What if the blockchain goes down after the Pix is paid?",
  "Webhook autêntico": "Authentic webhook",
  "O banco confirma o Pix com um aviso autêntico.": "The bank confirms the Pix with an authentic notice.",
  "PAGO → EMITINDO": "PAID → ISSUING",
  "Tentando emitir": "Trying to issue",
  "O servidor reserva a emissão e tenta gravar as cotas na rede.": "The server reserves the issuance and tries to write the shares to the network.",
  "Rede não responde": "Network not responding",
  "EMITINDO → EMISSAO_PENDENTE": "ISSUING → ISSUANCE_PENDING",
  "Problema: a rede está fora do ar. O dinheiro já entrou, mas as cotas não conseguem ser gravadas.": "Problem: the network is down. The money is in, but the shares can’t be written.",
  "“Seu dinheiro está protegido”": "“Your money is protected”",
  "Defesa: o pedido fica pendente, com contador de tentativas, e o app diz a verdade: o dinheiro está protegido e não precisa pagar de novo.":
    "Defense: the order stays pending, with a retry counter, and the app tells the truth: the money is protected and there’s no need to pay again.",
  "Recebemos": "We received",
  "seu Pix.": "your Pix.",
  "Seu dinheiro está protegido. Recebemos o Pix, mas o registro está demorando. Seguimos tentando sozinhos, e você não precisa pagar de novo.":
    "Your money is protected. We received the Pix, but recording is taking a while. We keep trying on our own, and you don’t need to pay again.",
  "Rede voltou: nova tentativa": "Network back: new attempt",
  "A rede volta. O servidor tenta de novo sozinho, conferindo antes se aquela emissão já não existe.":
    "The network comes back. The server retries on its own, first checking whether that issuance already exists.",
  "EMISSAO_PENDENTE → EMITINDO → CONCLUIDO · uma emissão": "ISSUANCE_PENDING → ISSUING → COMPLETED · one issuance",
  "Resultado: as cotas são registradas uma única vez, sem a pessoa fazer nada. Ela pode até fechar o app.":
    "Result: the shares are recorded exactly once, without the person doing anything. They can even close the app.",
  "A rede voltou e o registro terminou sozinho: uma emissão, sem pagar de novo.": "The network came back and recording finished on its own: one issuance, no paying again.",
  "O pedido fica em EMISSAO_PENDENTE com contador de tentativas; o servidor retoma sozinho, até depois de reiniciar.":
    "The order stays in ISSUANCE_PENDING with a retry counter; the server resumes on its own, even after a restart.",
  "A pessoa pode fechar o app: as cotas aparecem no Início quando o registro termina.": "The person can close the app: the shares show up on Home when recording finishes.",
  "rede indisponível → EMISSAO_PENDENTE; quando volta, conclui sem duplicar": "network unavailable → ISSUANCE_PENDING; when it’s back, completes without duplicating",
  "repete o webhook depois de reiniciar o servidor → continua uma emissão": "repeats the webhook after a server restart → still one issuance",

  // Queda depois do envio
  "Queda depois do envio": "Drop after sending",
  "E se a transação sair, mas a resposta da rede se perder?": "What if the transaction goes out, but the network’s response gets lost?",
  "Transação enviada… sem resposta": "Transaction sent… no response",
  "Problema: a transação sai, mas a resposta da rede se perde. O servidor não sabe se deu certo.": "Problem: the transaction goes out, but the network’s response is lost. The server doesn’t know if it worked.",
  "Não reenvia às cegas": "Doesn’t resend blindly",
  "Defesa: reenviar às cegas poderia emitir em dobro. Antes, o servidor pergunta à rede se aquele pagamento já foi emitido.":
    "Defense: resending blindly could issue twice. First, the server asks the network whether that payment was already issued.",
  "já existe?": "already exists?",
  "Reconciliação": "Reconciliation",
  "a emissão já existe na rede → adota": "the issuance already exists on the network → adopts it",
  "A rede mostra que a emissão já existe: o servidor adota essa transação em vez de criar outra.": "The network shows the issuance already exists: the server adopts that transaction instead of creating another.",
  "uma emissão, sem duplicar": "one issuance, no duplicate",
  "Resultado: um recibo, uma emissão, nenhuma cota em dobro. Só demorou alguns segundos a mais.": "Result: one receipt, one issuance, no double shares. It just took a few extra seconds.",
  "Pronto.": "Done.",
  "Demorou alguns segundos a mais. Nenhuma cota em dobro.": "It took a few extra seconds. No double shares.",
  "Antes de tentar de novo, o servidor pergunta à rede se aquele pagamento já foi emitido (reconciliação).":
    "Before retrying, the server asks the network whether that payment was already issued (reconciliation).",
  "O placar conta as emissões reconciliadas e mostra zero duplicadas.": "The scoreboard counts reconciled issuances and shows zero duplicates.",
  "emissão enviada e a rede caiu antes da resposta → reconcilia antes de tentar de novo": "issuance sent and the network dropped before responding → reconciles before retrying",

  // Transação rejeitada
  "Transação rejeitada": "Transaction rejected",
  "E se a rede recusar a emissão de vez?": "What if the network rejects the issuance for good?",
  "Rede rejeitou a emissão": "Network rejected the issuance",
  "EMITINDO → FALHA_EMISSAO": "ISSUING → ISSUANCE_FAILED",
  "Problema: a rede recusa a emissão de vez. O dinheiro entrou, mas as cotas não vão existir.": "Problem: the network rejects the issuance for good. The money came in, but the shares won’t exist.",
  "compensação, não meia-cota": "compensation, not half a share",
  "Defesa: o pedido vai para FALHA_EMISSAO e o Pix é devolvido. Nunca fica meia operação.": "Defense: the order goes to ISSUANCE_FAILED and the Pix is refunded. There’s never half a transaction.",
  "Falha explicada": "Failure explained",
  "“Devolvemos o Pix”": "“We refunded the Pix”",
  "Resultado: o app explica o que houve e confirma que o dinheiro voltou. Nunca um sucesso silencioso.": "Result: the app explains what happened and confirms the money came back. Never a silent success.",
  "Não conseguimos registrar.": "We couldn’t record it.",
  "Seu dinheiro voltou para a sua conta e nenhuma cota ficou pela metade.": "Your money went back to your account and no share was left halfway.",
  "Falha explícita, com devolução: nunca um sucesso silencioso.": "Explicit failure, with refund: never a silent success.",
  "Aqui está o limite da atomicidade: Pix e rede são dois sistemas; a garantia é compensar (devolver), não desfazer.":
    "Here is the limit of atomicity: Pix and the network are two systems; the guarantee is to compensate (refund), not to undo.",
  "transação rejeitada → FALHA_EMISSAO com devolução, nunca sucesso silencioso": "transaction rejected → ISSUANCE_FAILED with refund, never silent success",

  // Assinatura adulterada
  "Assinatura adulterada": "Tampered signature",
  "E se alguém trocar o texto ou assinar no lugar do investidor?": "What if someone swaps the text or signs in the investor’s place?",
  "Texto em português na tela": "Plain-language text on screen",
  "“Eu autorizo a compra de …”": "“I authorize the purchase of …”",
  "O app mostra o pedido de compra em português, para a pessoa ler antes de confirmar.": "The app shows the purchase order in plain language, for the person to read before confirming.",
  "✍ adulterada": "✍ tampered",
  "Assinatura que não confere": "Signature that doesn’t match",
  "texto trocado, outra chave ou outro site": "swapped text, another key or another site",
  "Problema: alguém troca o texto no caminho, assina com outra chave ou tenta usar uma assinatura feita em outro site.":
    "Problem: someone swaps the text on the way, signs with another key or tries to use a signature made on another site.",
  "P-256 sobre o desafio · domínio da passkey": "P-256 over the challenge · passkey domain",
  "Defesa: o servidor confere a assinatura sobre exatamente o texto mostrado, com a chave registrada daquela pessoa e para este site. Não confere: recusa.":
    "Defense: the server checks the signature over exactly the text shown, with that person’s registered key and for this site. No match: refused.",
  "Nada é cobrado": "Nothing is charged",
  "nenhuma cobrança Pix gerada": "no Pix charge created",
  "Resultado: nenhuma cobrança Pix é gerada. Sem assinatura válida, nada acontece.": "Result: no Pix charge is created. Without a valid signature, nothing happens.",
  "Não deu certo": "It didn’t work",
  "desta vez.": "this time.",
  "Nenhuma cobrança foi gerada. Tente de novo com o seu rosto ou digital.": "No charge was created. Try again with your face or fingerprint.",
  "recusa se o texto (desafio) for outro": "refuses if the text (challenge) is different",
  "Ao vivo: o celular emulado assina um texto com um caractere trocado. O servidor confere a assinatura com o texto original e com a chave registrada da pessoa, recusa e não gera cobrança.":
    "Live: the emulated phone signs a text with one character swapped. The server checks the signature against the original text and the person’s registered key, refuses and creates no charge.",
  "Com a passkey é igual: assinatura P-256 sobre o texto exato. A feita em outro site (phishing) também é recusada, porque a passkey está presa ao domínio. Essa parte não dá para provocar daqui; a prova é o teste.":
    "With the passkey it’s the same: a P-256 signature over the exact text. One made on another site (phishing) is also refused, because the passkey is bound to the domain. That part can’t be triggered from here; the proof is the test.",

  // Perdi o celular
  "E se o investidor perder o celular?": "What if the investor loses their phone?",
  "Abre o kit de emergência no celular novo": "Opens the emergency kit on the new phone",
  "A Glina confere; na espera, as cotas ficam paradas e dá para cancelar": "Glina checks; during the wait, the shares are frozen and it can be cancelled",
  "A chave nova entra no lugar da perdida": "The new key takes the place of the lost one",
  "Ninguém consegue mexer nas cotas sozinho, nem a Glina.": "Nobody can touch the shares alone, not even Glina.",
  "🔑 kit + chave nova": "🔑 kit + new key",
  "Pedido aberto pelo kit": "Request opened by the kit",
  "o kit confirma; a chave nova prova que funciona": "the kit confirms; the new key proves it works",
  "Defesa: no celular novo, ele abre o kit de emergência e cria uma chave nova. O kit confirma o pedido; sem ele, não há pedido. Nada muda ainda.": "Defense: on the new phone, they open the emergency kit and create a new key. The kit confirms the request; without it, there is no request. Nothing changes yet.",
  "kit + Glina": "kit + Glina",
  "A Glina confere": "Glina checks",
  "Verificação Glina, depois do kit": "Glina Verification, after the kit",
  "A Verificação Glina confere a identidade de novo e confirma. São duas partes independentes, e uma delas é sempre o investidor: a Glina sozinha nunca abre nem aprova um pedido.": "Glina Verification checks the identity again and confirms. They are two independent parties, and one of them is always the investor: Glina alone never opens or approves a request.",
  "Três camadas: passkey sincronizada (iCloud/Google); segundo aparelho como outra dona da mesma conta; e o kit de emergência (QR impresso ou em PDF, PIN opcional) junto com a Verificação Glina.": "Three layers: synced passkey (iCloud/Google); a second device as another owner of the same account; and the emergency kit (printed QR or PDF, optional PIN) together with Glina Verification.",
  "Sem o kit não há pedido: ele assina (EIP-712) a conta, a chave nova, a antiga e o nonce, e a chave nova prova que funciona assinando um desafio do servidor. A Verificação Glina só confirma depois do kit.": "Without the kit there is no request: it signs (EIP-712) the account, the new key, the old one and the nonce, and the new key proves it works by signing a server challenge. Glina Verification only confirms after the kit.",
  "O GlinaRecoveryController só sabe trocar uma chave por outra: não transfere, não resgata e não executa chamadas. Espera obrigatória com RecoveryLock no CotaGlina: nenhum resgate durante a espera; cancelamento pela própria conta ou pelo quórum.": "The GlinaRecoveryController can only swap one key for another: it doesn’t transfer, redeem or execute calls. Mandatory wait with RecoveryLock in CotaGlina: no redemption during the wait; cancellation by the account itself or by the quorum.",
  "Demonstração: a conferência de identidade é simulada por um botão, a pessoa de confiança só existe no ensaio do palco, e a espera é de 2 minutos.": "Demo: the identity check is simulated by a button, the trusted person only exists in the stage rehearsal, and the wait is 2 minutes.",
  "recuperação com o kit + Verificação Glina, espera, troca atômica e mesmo endereço (contrato e servidor)": "recovery with the kit + Glina Verification, wait, atomic swap and same address (contract and server)",
  "sem o kit não há pedido; assinatura de outra chave e prova de posse falsa são recusadas": "without the kit there is no request; another key’s signature and a fake proof of possession are refused",
  "kit substituído deixa de valer; pessoa de confiança simulada só no ensaio": "a replaced kit stops working; simulated trusted person only in the rehearsal",
  "navegador: kit em QR, celular novo, Verificação Glina, espera e acesso restaurado; o aparelho perdido perde a sessão": "browser: kit as QR, new phone, Glina Verification, wait and access restored; the lost device loses its session",
  "aberta pelo kit de emergência": "opened by the emergency kit",
  "falta a Verificação Glina": "Glina Verification still missing",
  "Aviso ao titular": "Notice to the holder",
  "a espera começou": "the wait started",
  "pedido aberto": "request opened",
  "\"Não fui eu\" cancela (envio simulado)": "“It wasn’t me” cancels (simulated sending)",
  "kit de emergência": "emergency kit",
  "pessoa de confiança": "trusted person",
  "Cria o kit de emergência": "Creates the emergency kit",
  "No celular antigo, o investidor cria o kit: uma folha com um QR, para imprimir ou salvar em PDF. Quem autoriza é a chave do próprio celular; a Glina não guarda cópia.": "On the old phone, the investor creates the kit: a sheet with a QR, to print or save as a PDF. The phone’s own key authorizes it; Glina keeps no copy.",
  "Abre o kit num celular novo": "Opens the kit on a new phone",
  "Aponta a câmera para o QR da folha (aqui, o ensaio entrega o QR direto). O celular novo cria uma chave nova e o kit confirma o pedido. Nada muda ainda.": "Points the camera at the sheet’s QR (here, the rehearsal hands over the QR directly). The new phone creates a new key and the kit confirms the request. Nothing changes yet.",
  "A Verificação Glina confere a identidade de novo e confirma: kit + Glina, duas partes independentes. Sem o kit não há pedido, e ninguém consegue mover as cotas.": "Glina Verification checks the identity again and confirms: kit + Glina, two independent parties. Without the kit there is no request, and nobody can move the shares.",
  "Ninguém, nem a Glina, consegue mover as cotas: o máximo que um pedido faz é esperar, e o dono pode cancelar.": "Nobody, not even Glina, can move the shares: the most a request can do is wait, and the owner can cancel.",
  "Ninguém além do investidor ganhou poder sobre as cotas: o kit e a Glina só confirmaram a troca de uma chave por outra.": "Nobody but the investor gained power over the shares: the kit and Glina only confirmed swapping one key for another.",
  "O app não mostrou o QR do kit.": "The app didn’t show the kit QR.",
  "Cria uma chave nova no celular novo": "Creates a new key on the new phone",
  "2 de 3 guardiões aprovam a troca": "2 of 3 guardians approve the swap",
  "Espera de segurança, com as cotas paradas": "Safety wait, with the shares frozen",
  "Mesma conta, mesmas cotas.": "Same account, same shares.",
  "Ninguém, nem a Glina, consegue mover as cotas.": "No one, not even Glina, can move the shares.",
  "E se o investidor perder o aparelho (e até a conta Apple ou Google)?": "What if the investor loses the device (and even the Apple or Google account)?",
  "Perdeu todas as chaves": "Lost every key",
  "Problema: o investidor perde o celular e também a conta Apple ou Google, onde a passkey estava sincronizada.":
    "Problem: the investor loses the phone and also the Apple or Google account where the passkey was synced.",
  "Pedido com chave nova": "Request with a new key",
  "Defesa: num aparelho novo, ele cria uma chave nova e pede a recuperação. Nada muda ainda: só os guardiões podem aprovar.":
    "Defense: on a new device, they create a new key and request recovery. Nothing changes yet: only the guardians can approve.",
  "Guardiões aprovam": "Guardians approve",
  "2 de 3": "2 of 3",
  "Verificação Glina + pessoa de confiança": "Glina Verification + trusted person",
  "Dois de três guardiões assinam a troca: a Verificação Glina (depois de conferir a identidade) e a pessoa de confiança. A Glina sozinha nunca chega ao quórum.":
    "Two of three guardians sign the swap: Glina Verification (after checking identity) and the trusted person. Glina alone never reaches the quorum.",
  "Espera com cotas bloqueadas": "Wait with shares locked",
  "72 h no produto · cancelável": "72 h in the product · cancellable",
  "Começa a espera obrigatória. As cotas ficam paradas, e qualquer chave do dono que ainda funcione pode cancelar se o pedido for de um golpista.":
    "The mandatory wait begins. The shares are frozen, and any owner key that still works can cancel if the request came from a scammer.",
  "Mesma conta, chave nova": "Same account, new key",
  "Resultado: depois da espera, a chave nova entra e a perdida sai na mesma transação. Mesmo endereço, mesmas cotas, e o aparelho perdido perde até a sessão aberta.":
    "Result: after the wait, the new key comes in and the lost one leaves in the same transaction. Same address, same shares, and the lost device even loses its open session.",
  "Acesso": "Access",
  "restaurado.": "restored.",
  "A chave perdida foi removida e a nova entrou no lugar dela. Mesma conta, mesmas cotas.": "The lost key was removed and the new one took its place. Same account, same shares.",
  "Três camadas: passkey sincronizada (iCloud/Google); segundo aparelho como outra dona da mesma conta; e recuperação de emergência com 2 de 3 guardiões.":
    "Three layers: synced passkey (iCloud/Google); a second device as another owner of the same account; and emergency recovery with 2 of 3 guardians.",
  "O GlinaRecoveryController só sabe trocar uma chave por outra: não transfere, não resgata e não executa chamadas. Os guardiões assinam (EIP-712) a conta, a chave nova, a antiga e um nonce.":
    "The GlinaRecoveryController can only swap one key for another: it doesn’t transfer, redeem or execute calls. The guardians sign (EIP-712) the account, the new key, the old one and a nonce.",
  "Espera obrigatória com RecoveryLock no CotaGlina: nenhum resgate durante a espera; cancelamento pela própria conta ou pelo quórum.":
    "Mandatory wait with RecoveryLock in CotaGlina: no redemption during the wait; cancellation by the account itself or by the quorum.",
  "Testado: contratos no Hardhat (com uma réplica da conta multi-dono) e o fluxo completo no app em rede simulada. Falta: publicar na Base Sepolia e provar com a Coinbase Smart Wallet real e as regras do patrocínio.":
    "Tested: contracts in Hardhat (with a replica of the multi-owner account) and the full flow in the app on a simulated network. Missing: publishing on Base Sepolia and proving it with the real Coinbase Smart Wallet and the sponsorship rules.",
  "Demonstração: a pessoa de confiança e a conferência de identidade são simuladas por botões, e a espera é de 2 minutos.":
    "Demo: the trusted person and the identity check are simulated by buttons, and the wait is 2 minutes.",
  "recuperação 2 de 3 com espera, troca atômica e mesmo endereço (contrato e servidor)": "2-of-3 recovery with wait, atomic swap and same address (contract and server)",
  "um guardião só não chega ao quórum; assinatura de quem não é guardião é recusada": "a single guardian doesn’t reach the quorum; a non-guardian’s signature is refused",
  "cancelamento durante a espera: cotas liberadas e assinaturas antigas não valem mais": "cancellation during the wait: shares unlocked and old signatures no longer valid",
  "RecoveryLock: nenhum resgate durante a espera": "RecoveryLock: no redemption during the wait",
  "navegador: outro aparelho, guardiões, espera e acesso restaurado; o aparelho perdido perde a sessão":
    "browser: another device, guardians, wait and access restored; the lost device loses its session",

  // Liquidação atômica
  "Liquidação atômica": "Atomic settlement",
  "E se alguém mudar os termos já aprovados (por exemplo, dobrar as cotas) antes de chegarem à rede?":
    "What if someone changes the already-approved terms (for example, doubling the shares) before they reach the network?",
  "Pix confirmado · saldo segregado": "Pix confirmed · segregated balance",
  "O Pix é confirmado. O dinheiro fica segregado: ainda não está disponível para a Glina, porque as cotas ainda não existem.":
    "The Pix is confirmed. The money stays segregated: it isn’t available to Glina yet, because the shares don’t exist yet.",
  "Duas atestações independentes": "Two independent attestations",
  "Duas chaves diferentes assinam os termos exatos da ordem: a de compliance (cadastro aprovado) e a do atestador de pagamento (o Pix conferido, com o mesmo valor).":
    "Two different keys sign the order’s exact terms: compliance (sign-up approved) and the payment attester (the Pix verified, same amount).",
  "Termos adulterados no caminho": "Terms tampered on the way",
  "Problema: depois das assinaturas, alguém dobra a quantidade de cotas no caminho até a rede, tentando emitir mais do que o Pix pagou.":
    "Problem: after the signatures, someone doubles the number of shares on the way to the network, trying to issue more than the Pix paid for.",
  "Contrato recusa a liquidação inteira": "Contract refuses the whole settlement",
  "Defesa: liquidarPedido confere as duas assinaturas sobre os termos recebidos. Elas valiam para a quantidade original, então nada acontece: nem aprovação da conta, nem emissão. É tudo ou nada.":
    "Defense: liquidarPedido checks both signatures over the terms received. They were valid for the original quantity, so nothing happens: no account approval, no issuance. All or nothing.",
  "Devolução presa ao Pix original": "Refund tied to the original Pix",
  "uma só, nunca acima do valor, confirmada pelo PSP": "only one, never above the amount, confirmed by the PSP",
  "O pedido vai para FALHA_EMISSAO e o Pix volta por uma devolução rastreada: presa ao Pix original, uma só, e só conta como devolvida quando o PSP confirma.":
    "The order goes to ISSUANCE_FAILED and the Pix comes back through a tracked refund: tied to the original Pix, only one, and it only counts as refunded when the PSP confirms.",
  "Nenhuma cota pela metade": "No half shares",
  "sem adulteração: aprovar + emitir numa transação": "no tampering: approve + issue in one transaction",
  "Resultado: ou as cotas chegam inteiras, numa única transação, e o repasse espera o bloco ficar final; ou nada é emitido e o Pix volta.":
    "Result: either the shares arrive whole, in a single transaction, and the payout waits for the block to be final; or nothing is issued and the Pix comes back.",
  "Nenhuma cota": "No share",
  "pela metade.": "left halfway.",
  "Ou as cotas chegam inteiras, ou o Pix volta.": "Either the shares arrive whole, or the Pix comes back.",
  "Ao vivo: depois das duas atestações, o servidor dobra a quantidade de propósito antes de enviar à rede. A rede confere as assinaturas, recusa a liquidação inteira e o Pix volta pela devolução rastreada.":
    "Live: after both attestations, the server doubles the quantity on purpose before sending it to the network. The network checks the signatures, refuses the whole settlement and the Pix comes back through the tracked refund.",
  "Atômico na rede: liquidarPedido aprova a conta e emite numa única transação, e só com as atestações de compliance e de pagamento (chaves diferentes) sobre os termos exatos.":
    "Atomic on the network: liquidarPedido approves the account and issues in a single transaction, and only with the compliance and payment attestations (different keys) over the exact terms.",
  "Entre Pix e rede não existe atomicidade real (são dois sistemas): o dinheiro fica segregado até a entrega comprovada, o repasse espera a finalização do bloco e a falha definitiva vira devolução rastreada (pedida → no PSP → concluída).":
    "Between Pix and the network there’s no real atomicity (they’re two systems): the money stays segregated until delivery is proven, the payout waits for block finality and a definitive failure becomes a tracked refund (requested → at the PSP → completed).",
  "Testado: contrato no Hardhat e todo o fluxo do servidor em rede simulada. Falta: publicar o CotaGlina v2 na Base Sepolia e ligar a um PSP com conta segregada de verdade.":
    "Tested: contract in Hardhat and the full server flow on a simulated network. Missing: publishing CotaGlina v2 on Base Sepolia and connecting to a PSP with a real segregated account.",
  "liquidação: aprova e emite numa transação só com as duas atestações": "settlement: approves and issues in a single transaction with both attestations",
  "repasse só depois da finalização; rede sem confirmar → sem devolução indevida": "payout only after finality; network not confirming → no wrongful refund",
  "devolução presa ao Pix original, uma só, nunca acima do valor": "refund tied to the original Pix, only one, never above the amount",
  "termos adulterados depois das atestações → liquidação recusada e Pix devolvido": "terms tampered after the attestations → settlement refused and Pix refunded",
};
