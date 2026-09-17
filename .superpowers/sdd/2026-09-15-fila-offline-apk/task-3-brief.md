# Task 3 — Serviço de sincronização e conectividade

Leia este arquivo primeiro; ele contém os requisitos exatos desta tarefa.

## Contexto

O armazenamento de fila da Task 2 está em
`apps/pmoc_app/lib/services/offline_queue_storage.dart`. A API já aceita
`executionId` idempotente. Agora crie o serviço que grava uma execução e tenta
enviá-la, além do listener de conectividade.

## Entrega

Criar `lib/services/offline_sync_service.dart` com:

- `OfflineSyncService.enqueueAndTry(Map<String, dynamic> payload, String token)` retornando `QueueSyncResult`;
- `OfflineSyncService.syncPending(String token)` processando por `createdAt`;
- estados `pending`, `syncing`, `failed` e confirmação que remove o item;
- UUID `executionId` incluído antes do enqueue;
- `SocketException`/`TimeoutException` tratados como pendência;
- erros HTTP de regra mantidos como `failed`, com mensagem visível;
- processamento contínuo dos demais itens mesmo quando um falhar.

Criar `lib/services/connectivity_service.dart` usando `connectivity_plus`.
O callback `onOnline` deve ser cancelável e só disparar para estados online.
Modificar `api_client.dart` apenas se necessário para transportar
`executionId` sem removê-lo do payload.

Criar `test/offline_sync_service_test.dart` cobrindo: falha de rede mantém o
item; sucesso posterior remove; ordem por criação; erro permanente não é
apagado; e dois itens continuam processáveis se o primeiro falhar.

## Teste

Seguir TDD: primeiro escrever e executar o teste para observar a falha, depois
implementar e executar:

```powershell
flutter test test/offline_sync_service_test.dart
flutter analyze lib/services/offline_sync_service.dart lib/services/connectivity_service.dart
```

Faça commit com `feat: sincroniza fila offline quando a rede retorna` e escreva
o relatório em
`.superpowers/sdd/2026-09-15-fila-offline-apk/task-3-report.md`.

Não altere checklist, telas ou API nesta tarefa e não use subagentes.
