# Revisao - Task 3: sincronizacao offline e conectividade

## Escopo revisado

- Commit: `df4da0f` (`feat: sincroniza fila offline quando a rede retorna`)
- Arquivos: `offline_sync_service.dart`, `connectivity_service.dart`, `api_client.dart` e testes associados.
- Requisitos: `task-3-brief.md`.

## Resultado

- Spec compliance: **FAIL**
- Task quality: **FAIL**

## Evidencia de conformidade

- PASS - `enqueueAndTry()` copia o payload, gera `executionId` antes de `_storage.enqueue()` e o teste confirma UUID (`offline_sync_service.dart:54-57`; `offline_sync_service_test.dart:24-30`).
- PASS - resposta sem rejeicoes remove somente o item confirmado (`offline_sync_service.dart:67-74`). O armazenamento nao possui exclusao automatica fora de `remove()` (`offline_queue_storage.dart:76-82`).
- PASS - `ApiException` e resposta rejeitada registram `failed` com mensagem (`offline_sync_service.dart:68-70,81-83`).
- PASS - o `for` captura erros por item e continua a fila (`offline_sync_service.dart:64-88`); o teste cobre primeiro item permanente falho e segundo bem-sucedido (`offline_sync_service_test.dart:88-107`).
- PASS - `pendingItems()` fornece ordem `created_at ASC` (`offline_queue_storage.dart:52-59`) e o servico a respeita (`offline_sync_service.dart:62-64`).
- PARCIAL - `ConnectivityService` filtra `ConnectivityResult.none` e oferece `cancel()` (`connectivity_service.dart:12-26`), mas o cancelamento nao impede o callback pendente da verificacao inicial.
- PASS - `ApiClient.syncServices()` serializa `records` sem remover campos, portanto preserva `executionId` (`api_client.dart:292-305`).

## Findings

### Alto - falhas de rede sao persistidas como `failed`, nao `pending`

**Evidencia:** os handlers de `SocketException` e `TimeoutException` chamam `_storage.markFailed()` em `offline_sync_service.dart:75-80`. `markFailed()` grava literalmente `state = 'failed'` em `offline_queue_storage.dart:62-74`. O teste codifica o comportamento contrario ao requisito, esperando `item.state == 'failed'` para falha de rede (`offline_sync_service_test.dart:27-29`).

**Impacto:** o requisito exige que indisponibilidade transitória permaneça em `pending`; a UI e qualquer logica que diferencie pendente de erro de regra a exibira como falha permanente.

### Medio - `cancel()` nao cancela a verificacao inicial assincrona

**Evidencia:** `listen()` instala a assinatura, aguarda `checkConnectivity()` e entao chama `onOnline()` sem confirmar que a assinatura ainda e a atual (`connectivity_service.dart:12-18`). Se `cancel()` ocorrer durante esse `await`, ele cancela a stream, mas a continuacao de `listen()` ainda pode disparar o callback.

**Impacto:** um servico descartado pode iniciar sincronizacao apos ter sido cancelado, contrariando o requisito de callback cancelavel.

### Medio - cobertura de testes insuficiente para conectividade e timeout

**Evidencia:** `offline_sync_service_test.dart` cobre `SocketException`, sucesso, ordenacao, `ApiException` e continuidade (`linhas 16-107`), mas nao cobre `TimeoutException`, eventos offline/online, nem cancelamento de `ConnectivityService`. Nao ha teste para `connectivity_service.dart` no commit.

**Impacto:** os dois caminhos mais sensiveis da conectividade ficaram sem regressao automatizada; a expectativa atual de estado `failed` tambem mascara a nao conformidade principal.

## Validacao executada

- `flutter test test/offline_sync_service_test.dart` - PASS (5 testes). Os testes passam, mas o primeiro valida estado `failed`, divergente da especificacao.
- `flutter analyze lib/services/offline_sync_service.dart lib/services/connectivity_service.dart` - PASS (sem problemas).
- `git diff --check df4da0f^ df4da0f` - PASS (sem saida).
