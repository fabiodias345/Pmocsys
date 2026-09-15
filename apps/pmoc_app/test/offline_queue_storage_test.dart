import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:pmoc_app/services/offline_queue_storage.dart';
import 'package:sqflite_common_ffi/sqflite_ffi.dart';

void main() {
  setUpAll(() {
    sqfliteFfiInit();
    databaseFactory = databaseFactoryFfi;
  });

  test(
    'preserva executionId e fotos apos recriar a instancia',
    () async {
      final directory = await Directory.systemTemp.createTemp('offline_queue_');
      final databasePath = '${directory.path}${Platform.pathSeparator}queue.db';
      addTearDown(() => directory.delete(recursive: true));

      final firstStorage = OfflineQueueStorage.forTest(databasePath: databasePath);
      await firstStorage.enqueue({
        'executionId': 'execucao-123',
        'photos': [
          {'path': '/tmp/foto-1.jpg', 'takenAt': '2026-09-15T12:00:00Z'},
        ],
      });
      await firstStorage.close();

      final recreatedStorage = OfflineQueueStorage.forTest(
        databasePath: databasePath,
      );
      addTearDown(recreatedStorage.close);

      final items = await recreatedStorage.pendingItems();

      expect(items, hasLength(1));
      expect(items.single.executionId, 'execucao-123');
      expect(items.single.payload, {
        'executionId': 'execucao-123',
        'photos': [
          {'path': '/tmp/foto-1.jpg', 'takenAt': '2026-09-15T12:00:00Z'},
        ],
      });
    },
  );

  test('mantem item falho na fila e registra a tentativa de sincronizacao', () async {
    final storage = OfflineQueueStorage.forTest();
    addTearDown(storage.close);
    await storage.enqueue({'executionId': 'execucao-456', 'photos': []});

    final item = (await storage.pendingItems()).single;
    await storage.markSyncing(item.id);
    expect(await storage.pendingItems(), isEmpty);

    await storage.markFailed(item.id, 'sem conexao');

    final failedItem = (await storage.pendingItems()).single;
    expect(failedItem.state, 'failed');
    expect(failedItem.attempts, 1);
    expect(failedItem.lastError, 'sem conexao');
    expect(await storage.pendingCount(), 1);
  });
}
