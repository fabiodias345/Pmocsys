# Task 2 — Armazenamento SQLite da fila

Leia este arquivo primeiro; ele contém os requisitos exatos desta tarefa.

## Contexto

O APK Flutter está em `apps/pmoc_app`. Não há armazenamento persistente para
conclusões offline. Crie uma camada independente para que o serviço de
sincronização posterior não precise conhecer SQL.

## Entrega

Modificar `apps/pmoc_app/pubspec.yaml` e lockfile para adicionar `sqflite` e
`path`. Criar `lib/services/offline_queue_storage.dart` com:

- `OfflineQueueItem(id, executionId, payload, createdAt, attempts, lastError, state)`;
- `enqueue(Map<String, dynamic> payload)`;
- `pendingItems()`;
- `markSyncing(id)`;
- `markFailed(id, error)`;
- `remove(id)`;
- `pendingCount()`;
- fábrica `OfflineQueueStorage.forTest()` usando banco isolado de teste.

Criar `test/offline_queue_storage_test.dart` e testar que o payload com
`executionId` e fotos continua disponível após recriar a instância. Use SQLite
com tabela `offline_queue`, JSON UTF-8, transações para mudanças de estado e
ordenação por `created_at`. A fila não deve apagar itens sozinha.

## Teste

Primeiro rode o teste e confirme a falha esperada, depois implemente e rode:

```powershell
flutter test test/offline_queue_storage_test.dart
flutter analyze lib/services/offline_queue_storage.dart
```

Faça commit com `feat: adiciona armazenamento persistente da fila offline` e
escreva o relatório em
`.superpowers/sdd/2026-09-15-fila-offline-apk/task-2-report.md`.

Não altere a API, a checklist ou a UI nesta tarefa e não use subagentes.
