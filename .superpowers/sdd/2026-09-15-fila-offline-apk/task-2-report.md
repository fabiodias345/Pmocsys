# Task 2 - Armazenamento SQLite da fila offline

## Status

Concluida.

## Commit

`feat: adiciona armazenamento persistente da fila offline`

## Comandos e resultados

- `flutter test test/offline_queue_storage_test.dart` (RED): falhou como esperado, pois `offline_queue_storage.dart` ainda nao existia.
- `flutter test test/offline_queue_storage_test.dart`: 2 testes aprovados.
- `flutter analyze lib/services/offline_queue_storage.dart`: sem problemas.
- `git diff --check`: sem erros de espacos.

## Preocupacoes

- `sqflite_common_ffi` esta em `dev_dependencies` somente para executar SQLite real nos testes de desktop; o APK usa `sqflite`.
- A fila so remove registros quando `remove(id)` e chamado explicitamente.
- Arquivos nao rastreados preexistentes da Task 1 e do planejamento foram preservados fora deste commit.
