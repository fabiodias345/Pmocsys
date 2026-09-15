# Task 1 - Fila offline APK

Status: concluida

Commit: feat: torna sincronizacao do apk idempotente

Testes:
- `node --test --test-reporter=spec apps/api/test/app-sync.test.js` - 1 aprovado, 0 falhas.
- `git diff --check` - sem erros de espacos.

Preocupacoes:
- A chave de execucao e globalmente unica e devolve sucesso somente para a mesma empresa e equipe.
- Novos envios ainda exigem uma ordem da equipe em status permitido; ordem concluida so e aceita no reenvio idempotente.
