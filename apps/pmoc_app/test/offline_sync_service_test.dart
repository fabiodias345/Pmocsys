import 'dart:async';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:pmoc_app/services/api_client.dart';
import 'package:pmoc_app/services/connectivity_service.dart';
import 'package:pmoc_app/services/offline_queue_storage.dart';
import 'package:pmoc_app/services/offline_sync_service.dart';
import 'package:sqflite_common_ffi/sqflite_ffi.dart';
import 'package:connectivity_plus/connectivity_plus.dart';

void main() {
  setUpAll(() {
    sqfliteFfiInit();
    databaseFactory = databaseFactoryFfi;
  });

  test('mantem na fila quando o envio falha por rede', () async {
    final storage = OfflineQueueStorage.forTest();
    addTearDown(storage.close);
    final service = OfflineSyncService(
      storage: storage,
      syncRecords: (_, __) => throw const SocketException('sem rede'),
    );

    final result = await service.enqueueAndTry({'orderId': 1}, 'token');
    final item = (await storage.pendingItems()).single;

    expect(result.pending, 1);
    expect(item.state, 'pending');
    expect(item.lastError, contains('rede'));
    expect(item.payload['executionId'], matches(RegExp(r'^[0-9a-f-]{36}$')));
  });

  test('mantem na fila como pendente quando o envio expira', () async {
    final storage = OfflineQueueStorage.forTest();
    addTearDown(storage.close);
    final service = OfflineSyncService(
      storage: storage,
      syncRecords: (_, __) => throw TimeoutException('tempo esgotado'),
    );

    final result = await service.enqueueAndTry({'orderId': 1}, 'token');
    final item = (await storage.pendingItems()).single;

    expect(result.pending, 1);
    expect(item.state, 'pending');
    expect(item.lastError, contains('Tempo'));
  });

  test('remove da fila quando uma tentativa posterior tem sucesso', () async {
    final storage = OfflineQueueStorage.forTest();
    addTearDown(storage.close);
    var online = false;
    final service = OfflineSyncService(
      storage: storage,
      syncRecords: (_, __) {
        if (!online) throw const SocketException('sem rede');
        return Future.value(const SyncResult(synced: 1, rejected: 0));
      },
    );

    await service.enqueueAndTry({'orderId': 1}, 'token');
    online = true;
    final result = await service.syncPending('token');

    expect(result.synced, 1);
    expect(await storage.pendingItems(), isEmpty);
  });

  test('sincroniza itens pela ordem de criacao', () async {
    final storage = OfflineQueueStorage.forTest();
    addTearDown(storage.close);
    final sentOrders = <int>[];
    final service = OfflineSyncService(
      storage: storage,
      syncRecords: (records, _) {
        sentOrders.add(records.single['orderId'] as int);
        return Future.value(const SyncResult(synced: 1, rejected: 0));
      },
    );
    await storage.enqueue({
      'executionId': '00000000-0000-4000-8000-000000000001',
      'orderId': 1,
    });
    await storage.enqueue({
      'executionId': '00000000-0000-4000-8000-000000000002',
      'orderId': 2,
    });

    await service.syncPending('token');

    expect(sentOrders, [1, 2]);
  });

  test('mantem falha permanente e sua mensagem visivel', () async {
    final storage = OfflineQueueStorage.forTest();
    addTearDown(storage.close);
    final service = OfflineSyncService(
      storage: storage,
      syncRecords: (_, __) => throw const ApiException('Ordem encerrada.'),
    );

    final result = await service.enqueueAndTry({'orderId': 1}, 'token');
    final item = (await storage.pendingItems()).single;

    expect(result.failed, 1);
    expect(item.state, 'failed');
    expect(item.lastError, 'Ordem encerrada.');
  });

  test('continua os proximos itens quando o primeiro falha', () async {
    final storage = OfflineQueueStorage.forTest();
    addTearDown(storage.close);
    final service = OfflineSyncService(
      storage: storage,
      syncRecords: (records, _) {
        if (records.single['orderId'] == 1) {
          throw const ApiException('Ordem encerrada.');
        }
        return Future.value(const SyncResult(synced: 1, rejected: 0));
      },
    );
    await storage.enqueue({
      'executionId': '00000000-0000-4000-8000-000000000001',
      'orderId': 1,
    });
    await storage.enqueue({
      'executionId': '00000000-0000-4000-8000-000000000002',
      'orderId': 2,
    });

    final result = await service.syncPending('token');

    expect(result.synced, 1);
    expect(result.failed, 1);
    expect((await storage.pendingItems()).single.payload['orderId'], 1);
  });

  test('dispara apenas quando a conectividade fica online', () async {
    final changes = StreamController<List<ConnectivityResult>>.broadcast();
    addTearDown(changes.close);
    final calls = <String>[];
    final service = ConnectivityService(
      connectivityChanges: changes.stream,
      checkConnectivity: () async => [ConnectivityResult.none],
    );
    addTearDown(service.cancel);

    await service.listen(() => calls.add('online'));
    changes.add([ConnectivityResult.none]);
    changes.add([ConnectivityResult.wifi]);
    await Future<void>.delayed(Duration.zero);

    expect(calls, ['online']);
  });

  test('cancelamento bloqueia callback de verificacao pendente', () async {
    final check = Completer<List<ConnectivityResult>>();
    final changes = StreamController<List<ConnectivityResult>>.broadcast();
    addTearDown(changes.close);
    var calls = 0;
    final service = ConnectivityService(
      connectivityChanges: changes.stream,
      checkConnectivity: () => check.future,
    );

    final listening = service.listen(() => calls += 1);
    await Future<void>.delayed(Duration.zero);
    await service.cancel();
    check.complete([ConnectivityResult.wifi]);
    await listening;
    changes.add([ConnectivityResult.wifi]);
    await Future<void>.delayed(Duration.zero);

    expect(calls, 0);
  });
}
