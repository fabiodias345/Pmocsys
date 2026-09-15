# Task 1 - Fila offline APK

Status: concluida

Commit: feat: torna sincronizacao do apk idempotente

Testes:
- `node --test --test-reporter=spec apps/api/test/app-sync.test.js` - 1 aprovado, 0 falhas.
- `git diff --check` - sem erros de espacos.

Preocupacoes:
- A chave de execucao e globalmente unica e devolve sucesso somente para a mesma empresa e equipe.
- Novos envios ainda exigem uma ordem da equipe em status permitido; ordem concluida so e aceita no reenvio idempotente.

## Fix round 1

Status: concluida

Comandos e resultados:
- `node --test apps/api/test/app-sync.test.js` - falhou antes da correcao: o mesmo `executionId` retornou `synced: 1` para outra ordem.
- `node --test apps/api/test/app-sync.test.js` - 1 aprovado, 0 falhas apos validar `execution_id` e `order_id`.
- `git diff --check` - sem erros de espacos.

Preocupacoes:
- O reenvio idempotente exige correspondencia de empresa, equipe e ordem; reutilizacao da chave para outra ordem retorna `execution_order_mismatch`.

## Fix round 2

Status: concluida

Comandos e resultados:
- `node --test apps/api/test/app-sync.test.js` - 1 aprovado, 0 falhas; cobre novo `executionId` para ordem concluida com rejeicao.
- `git diff --check` - sem erros de espacos.
