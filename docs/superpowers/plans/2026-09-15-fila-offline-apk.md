# Fila offline do APK Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Persistir conclusões do APK sem internet e sincronizá-las depois, sem perda de evidências ou duplicidade no PMOCSYS.

**Architecture:** O APK grava o payload completo em SQLite antes de tentar a API. Um serviço de fila processa itens pendentes em ordem, dispara ao retomar o app ou recuperar a rede e só remove após confirmação idempotente do servidor. A API recebe um `executionId` único e reconhece reenvios já aplicados.

**Tech Stack:** Flutter/Dart 3.12+, `sqflite`, `path`, `connectivity_plus`, `shared_preferences`, API Node.js, PostgreSQL e testes `flutter_test`/`node:test`.

**Spec:** `docs/superpowers/specs/2026-09-15-fila-offline-apk-design.md`

## Global Constraints

- O payload offline contém checklist, fotos, assinatura, GPS e demais evidências já produzidas pelo APK.
- O item só é removido após confirmação de sucesso da API.
- O reenvio do mesmo `executionId` é sucesso idempotente e não cria segundo registro PMOC.
- Falhas de rede permanecem pendentes; falhas de regra ficam visíveis para decisão do técnico.
- A pendência continua vinculada ao técnico e à equipe que a criou.
- Não liberar faturamento nem concluir a O.S. sem as evidências obrigatórias existentes.

---

### Task 1: Contrato de idempotência na API

**Files:**
- Modify: `apps/api/src/app-routes.js` na rotina de sincronização.
- Test: `apps/api/test/app-sync.test.js`.

**Interfaces:**
- Consumes: `record.executionId`, `orderId`, `equipmentId`, `serviceType` e o técnico autenticado.
- Produces: resposta `synced` idempotente para uma execução previamente gravada.

- [ ] **Step 1: Write the failing test**

Adicionar um teste que envia o mesmo `executionId` duas vezes e verifica que a segunda resposta contém `synced: 1`, sem nova linha em `pmoc_records`.

```js
test('reenvio do mesmo executionId retorna sucesso sem duplicar PMOC', async () => {
  const first = await sync({ executionId: 'exec-1', orderId: 4168 });
  const second = await sync({ executionId: 'exec-1', orderId: 4168 });
  assert.equal(first.synced, 1);
  assert.equal(second.synced, 1);
  assert.equal(await countRecordsByExecution('exec-1'), 1);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test apps/api/test/app-sync.test.js`

Expected: FAIL porque o payload não possui `executionId` persistido e a segunda tentativa é rejeitada pela ordem já concluída.

- [ ] **Step 3: Write minimal implementation**

Criar uma migração com coluna `execution_id TEXT NOT NULL UNIQUE` em uma tabela de execuções ou no ledger, consultar essa chave antes da validação de status da ordem e retornar o mesmo resultado quando a execução já estiver confirmada. Manter a proteção de empresa/equipe antes da resposta idempotente.

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test apps/api/test/app-sync.test.js`

Expected: PASS e uma única execução gravada.

- [ ] **Step 5: Commit**

```bash
git add database/migrations apps/api/src/app-routes.js apps/api/test/app-sync.test.js
git commit -m "feat: torna sincronizacao do apk idempotente"
```

### Task 2: Armazenamento SQLite da fila

**Files:**
- Modify: `apps/pmoc_app/pubspec.yaml` e `apps/pmoc_app/pubspec.lock`.
- Create: `apps/pmoc_app/lib/services/offline_queue_storage.dart`.
- Test: `apps/pmoc_app/test/offline_queue_storage_test.dart`.

**Interfaces:**
- Produces `OfflineQueueItem(id, executionId, payload, createdAt, attempts, lastError, state)`.
- Produces `enqueue(Map<String, dynamic> payload)`, `pendingItems()`, `markSyncing(id)`, `markFailed(id, error)`, `remove(id)` e `pendingCount()`.

- [ ] **Step 1: Write the failing test**

Testar enqueue, leitura após recriar a instância e remoção apenas explícita:

```dart
test('mantém payload e evidências depois de reabrir o armazenamento', () async {
  final first = OfflineQueueStorage.forTest();
  final id = await first.enqueue({'executionId': 'exec-1', 'photos': ['abc']});
  final second = OfflineQueueStorage.forTest();
  final pending = await second.pendingItems();
  expect(pending.single.id, id);
  expect(pending.single.payload['photos'], ['abc']);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `flutter test test/offline_queue_storage_test.dart`

Expected: FAIL porque o armazenamento ainda não existe.

- [ ] **Step 3: Write minimal implementation**

Adicionar `sqflite` e `path`, criar banco `pmoc_offline_queue.db` com tabela `offline_queue`, serializar o payload como JSON UTF-8, usar transações para estados e manter imagens/assinatura dentro do payload. A fábrica `forTest()` deve usar banco temporário do teste.

- [ ] **Step 4: Run test to verify it passes**

Run: `flutter test test/offline_queue_storage_test.dart`

Expected: PASS para persistência, ordenação por `created_at` e remoção.

- [ ] **Step 5: Commit**

```bash
git add apps/pmoc_app/pubspec.yaml apps/pmoc_app/pubspec.lock apps/pmoc_app/lib/services/offline_queue_storage.dart apps/pmoc_app/test/offline_queue_storage_test.dart
git commit -m "feat: adiciona armazenamento persistente da fila offline"
```

### Task 3: Serviço de sincronização e conectividade

**Files:**
- Create: `apps/pmoc_app/lib/services/offline_sync_service.dart`.
- Create: `apps/pmoc_app/lib/services/connectivity_service.dart`.
- Modify: `apps/pmoc_app/lib/services/api_client.dart`.
- Test: `apps/pmoc_app/test/offline_sync_service_test.dart`.

**Interfaces:**
- `OfflineSyncService.enqueueAndTry(Map<String, dynamic> payload, String token)` retorna `QueueSyncResult`.
- `OfflineSyncService.syncPending(String token)` processa pendências pela data de criação.
- `ConnectivityService.onOnline` dispara uma função sem depender de estado visual.

- [ ] **Step 1: Write the failing test**

Testar que uma exceção de rede mantém a fila e que uma confirmação remove o item:

```dart
test('falha de rede mantém pendência e sucesso posterior remove', () async {
  final result = await service.enqueueAndTry(payload, 'token');
  expect(result.state, QueueState.pending);
  api.nextSyncResult = const SyncResult(synced: 1, rejected: 0);
  await service.syncPending('token');
  expect(await storage.pendingCount(), 0);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `flutter test test/offline_sync_service_test.dart`

Expected: FAIL porque `executionId` ainda não é gerado nem há serviço de fila.

- [ ] **Step 3: Write minimal implementation**

Gerar UUID por execução, incluir `executionId` no payload antes do enqueue, classificar `SocketException`/`TimeoutException` como pendência, marcar erros HTTP de regra como `failed` e continuar processando os demais itens. O listener de conectividade deve reagir apenas a estados online e ser cancelável no `dispose`.

- [ ] **Step 4: Run test to verify it passes**

Run: `flutter test test/offline_sync_service_test.dart`

Expected: PASS para falha transitória, falha permanente, ordem de processamento e remoção após confirmação.

- [ ] **Step 5: Commit**

```bash
git add apps/pmoc_app/lib/services/offline_sync_service.dart apps/pmoc_app/lib/services/connectivity_service.dart apps/pmoc_app/lib/services/api_client.dart apps/pmoc_app/test/offline_sync_service_test.dart
git commit -m "feat: sincroniza fila offline quando a rede retorna"
```

### Task 4: Integração na conclusão da checklist

**Files:**
- Modify: `apps/pmoc_app/lib/features/checklist/checklist_page.dart` na rotina `_completeChecklist`.
- Modify: `apps/pmoc_app/lib/app/pmoc_app.dart` para iniciar o serviço compartilhado.
- Test: `apps/pmoc_app/test/widget_test.dart` ou novo `offline_checklist_test.dart`.

**Interfaces:**
- `ChecklistPage` entrega o payload completo ao `OfflineSyncService` antes de chamar `onComplete`.
- `PmocApp` disponibiliza o serviço para páginas e ciclo de vida.

- [ ] **Step 1: Write the failing test**

Simular conclusão com API indisponível, fechar/reabrir o fluxo e verificar a mensagem “Salvo no aparelho — aguardando sincronização”, sem chamar `onComplete` como se o servidor tivesse confirmado.

- [ ] **Step 2: Run test to verify it fails**

Run: `flutter test test/offline_checklist_test.dart`

Expected: FAIL porque `_completeChecklist` chama diretamente `/app/sync` e só mostra SnackBar de falha.

- [ ] **Step 3: Write minimal implementation**

Substituir a chamada direta por `enqueueAndTry`, manter o formulário fechado somente quando o payload estiver persistido e mostrar estado local quando a rede falhar. Preservar a sessão de evidências do robô e todos os campos atuais do payload.

- [ ] **Step 4: Run test to verify it passes**

Run: `flutter test test/offline_checklist_test.dart`

Expected: PASS para modo online, modo offline e payload completo.

- [ ] **Step 5: Commit**

```bash
git add apps/pmoc_app/lib/features/checklist/checklist_page.dart apps/pmoc_app/lib/app/pmoc_app.dart apps/pmoc_app/test
git commit -m "feat: salva conclusoes da checklist sem internet"
```

### Task 5: Tela de pendências e validação ponta a ponta

**Files:**
- Create: `apps/pmoc_app/lib/features/sincronizacao/pending_sync_page.dart`.
- Modify: `apps/pmoc_app/lib/app/pmoc_app.dart` e o dashboard para exibir contador.
- Modify: `apps/pmoc_app/README.md` e `docs/evidencias-robo-dutos.md`.
- Test: `apps/pmoc_app/test/pending_sync_page_test.dart`.

**Interfaces:**
- A tela consome `pendingItems()` e chama `syncPending(token)`.
- Exibe quantidade, data, ordem, erro e botão “Sincronizar agora”.

- [ ] **Step 1: Write the failing test**

Verificar que uma pendência aparece com estado aguardando, mostra o erro de uma falha permanente e permite o reenvio manual.

- [ ] **Step 2: Run test to verify it fails**

Run: `flutter test test/pending_sync_page_test.dart`

Expected: FAIL porque não existe tela nem rota de pendências.

- [ ] **Step 3: Write minimal implementation**

Adicionar a tela com atualização ao retornar ao foreground, contador no acesso principal e mensagens distintas para “aguardando sincronização”, “sincronizando” e “atenção necessária”. Não apagar pendências pela interface sem confirmação explícita.

- [ ] **Step 4: Run test to verify it passes**

Run: `flutter test test/pending_sync_page_test.dart`; `flutter analyze lib`

Expected: PASS; análise sem novos erros.

- [ ] **Step 5: Run acceptance checks**

```powershell
flutter test
node --test apps/api/test/app-sync.test.js apps/api/test/robot-evidence.test.js apps/api/test/reports-pdf.test.js
```

Confirmar manualmente: concluir sem rede, fechar o APK, reabrir com rede, observar `synced: 1` no servidor e verificar que não há segundo `pmoc_record`.

- [ ] **Step 6: Commit**

```bash
git add apps/pmoc_app docs
git commit -m "feat: exibe pendencias de sincronizacao do apk"
```
