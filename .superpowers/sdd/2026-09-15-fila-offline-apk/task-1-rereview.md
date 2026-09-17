# Task 1 re-review - fila offline APK

Escopo: somente `f1b9b18..ccd97a7`, avaliado com o contrato da Task 1.

## ADDRESSED

- O `executionId` previamente confirmado agora e consultado com `company_id`, `team_id` e `order_id`. O reenvio so retorna `synced` quando os tres vinculam a mesma execucao e a mesma ordem.
- O caminho de conflito concorrente apos `INSERT ... ON CONFLICT` aplica a mesma comparacao. Reutilizar a chave para outra ordem da mesma empresa/equipe retorna `execution_order_mismatch`; para outra empresa/equipe, `execution_not_yours` permanece.
- O teste cria uma segunda ordem da mesma equipe, reutiliza o mesmo `executionId` nela e confirma `rejected: 1`, `synced: 0` e `execution_order_mismatch`.
- Para um novo `executionId`, a validacao de status continua antes da insercao no ledger: apenas ordens nos status permitidos seguem para sincronizacao. O patch nao removeu nem deslocou essa validacao.
- Verificacao executada: `node --test apps/api/test/app-sync.test.js` - 1 aprovado, 0 falhas. `git diff --check f1b9b18 ccd97a7` - sem saida.

## NOT ADDRESSED

- O teste nao cobre a validacao de status de um novo envio. As duas ordens de fixture estao em `scheduled`, e o caso de reutilizacao do `executionId` e rejeitado antes de alcancar `allowedStatuses`. Falta um cenario com outro `executionId` e ordem em status nao permitido, verificando rejeicao e ausencia de PMOC/ledger.

## Nova quebra

- Nenhuma nova quebra funcional foi identificada no intervalo revisado. A lacuna acima e de cobertura de teste; o codigo ainda preserva a validacao de status.

## Veredicto

NOT ADDRESSED - o finding de vinculacao `executionId`/`orderId` foi corrigido e coberto, mas a cobertura exigida para a validacao de status de novo envio continua ausente.
