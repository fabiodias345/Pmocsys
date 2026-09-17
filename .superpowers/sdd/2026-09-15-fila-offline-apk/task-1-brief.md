# Task 1 — Contrato de idempotência na API

Leia este arquivo primeiro; ele contém os requisitos exatos desta tarefa.

## Contexto

No projeto PMOCSYS, a API Node está em `apps/api/src/app-routes.js` e recebe
conclusões do APK em `POST /app/sync`. O APK precisará reenviar a mesma
execução quando ficar offline. A API deve reconhecer o mesmo
`record.executionId` sem criar outro PMOC e sem rejeitar a ordem já concluída.

## Entrega

Modificar a API e criar `apps/api/test/app-sync.test.js` para garantir:

```js
test('reenvio do mesmo executionId retorna sucesso sem duplicar PMOC', async () => {
  const first = await sync({ executionId: 'exec-1', orderId: 4168 });
  const second = await sync({ executionId: 'exec-1', orderId: 4168 });
  assert.equal(first.synced, 1);
  assert.equal(second.synced, 1);
  assert.equal(await countRecordsByExecution('exec-1'), 1);
});
```

Criar uma migração PostgreSQL com `execution_id TEXT NOT NULL UNIQUE` em uma
tabela de execuções ou no ledger. Consultar a chave depois de validar empresa,
técnico e equipe, mas antes da validação de status da ordem. Quando a execução
já estiver confirmada, retornar sucesso idempotente. Preservar a proteção contra
acesso por outra empresa/equipe.

## Teste

Primeiro execute e observe a falha esperada:

```powershell
node --test apps/api/test/app-sync.test.js
```

Depois da implementação, execute novamente e deixe o teste verde. Faça também
`git diff --check`.

## Restrições

- Não altere o APK nesta tarefa.
- Não altere ordens de outras equipes.
- Não remova a proteção existente de empresa/equipe.
- Não despache subagentes.
- Faça commit da tarefa com a mensagem `feat: torna sincronizacao do apk idempotente`.

Escreva o relatório em
`.superpowers/sdd/2026-09-15-fila-offline-apk/task-1-report.md`, informando
status, commit, testes e preocupações.
