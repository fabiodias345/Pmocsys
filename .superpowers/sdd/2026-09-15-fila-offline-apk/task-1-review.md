# Task 1 review — fila offline APK

## Veredictos

- **Spec compliance: FAIL**
- **Task quality: FAIL**

## Findings

### Important

1. Um `executionId` já confirmado é aceito para qualquer `orderId` da mesma empresa/equipe, mesmo não sendo o reenvio da execução original.

   Evidência: `apps/api/src/app-routes.js` consulta apenas `company_id, team_id` em `app_sync_executions` (linhas 272–282) e retorna `{ status: 'synced' }` sem comparar `order_id` persistido com `record.orderId`. A tabela registra `order_id` (`database/migrations/044_app_sync_executions.sql`, linha 5), mas esse campo não é usado na confirmação. Assim, uma colisão ou erro do cliente que envie o mesmo `executionId` para uma segunda ordem da mesma equipe recebe sucesso e a segunda ordem não é processada. Isso viola a semântica de “mesma execução”.

2. O teste cobre apenas o reenvio idêntico e não protege o isolamento do identificador em relação à ordem.

   Evidência: `apps/api/test/app-sync.test.js` envia o mesmo objeto `record` duas vezes (linhas 107–110) e verifica um único PMOC/ledger (linhas 113–121). Não existe cenário que reutilize o `executionId` com outro `orderId` da mesma equipe e exija rejeição. Portanto, o teste não detectaria o finding 1.

### Minor

1. A implementação mantém compatibilidade implícita para registros sem `executionId` usando `legacy-order-${orderId}` (`app-routes.js`, linha 253). Isso torna todos os envios legados de uma ordem idempotentes sob a mesma chave, inclusive execuções legitimamente distintas dessa ordem. O requisito fala em `record.executionId`; tornar a chave obrigatória ou documentar explicitamente a compatibilidade reduziria ambiguidade.

## Evidência de requisitos atendidos

- A API lê `record.executionId`, consulta execuções já confirmadas após validar a ordem/equipe e antes da lista de status permitidos (`app-routes.js`, linhas 253–282 e 290–293).
- Para o mesmo identificador, empresa e equipe, retorna `synced`; para empresa/equipe diferentes, retorna `execution_not_yours` (`app-routes.js`, linhas 276–281 e 309–319).
- A migration cria chave primária global em `execution_id` e índices de empresa/equipe (`044_app_sync_executions.sql`, linhas 1–10).
- O primeiro e o segundo envio estão cobertos e passaram: `node --test --test-reporter=spec apps/api/test/app-sync.test.js` — 1 aprovado, 0 falhas. `git diff --check b786db6..HEAD` não reportou erros.

## Escopo revisado

- `git diff b786db6..HEAD`
- `database/migrations/044_app_sync_executions.sql`
- `apps/api/test/app-sync.test.js`
