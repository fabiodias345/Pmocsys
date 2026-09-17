# Task 1 - Re-revisao final

Escopo: somente o fix entre `ccd97a7` e `1b078f2`, considerando os findings anteriores.

## Findings

- **ADDRESSED** - Mesmo `executionId` e mesma ordem retorna sucesso idempotente. O primeiro envio conclui a ordem; o segundo envio do mesmo `record` retorna `synced: 1`, e o teste confirma um unico PMOC e um unico ledger para o identificador.
- **ADDRESSED** - Mesmo `executionId` para outra ordem e rejeitado. O teste usa `secondOrderId` da mesma equipe e exige `synced: 0`, `rejected: 1` e `execution_order_mismatch`.
- **ADDRESSED** - Novo `executionId` para ordem ja concluida e rejeitado. Depois do primeiro envio concluir `orderId`, o teste envia `${executionId}-new` para a mesma ordem e exige `synced: 0`, `rejected: 1` e `order_not_found_or_not_yours`.
- **NOT ADDRESSED (minor anterior)** - Registros sem `executionId` continuam usando a chave implicita `legacy-order-${orderId}`. O intervalo revisado nao altera nem documenta essa compatibilidade. Nao bloqueia o contrato testado para registros que fornecem `executionId`.

## Veredictos

- **Spec compliance: PASS**
- **Task quality: PASS**

## Verificacao

- `node --test apps/api/test/app-sync.test.js` - 1 aprovado, 0 falhas.
- `git diff --check ccd97a7 1b078f2` - sem saida.
