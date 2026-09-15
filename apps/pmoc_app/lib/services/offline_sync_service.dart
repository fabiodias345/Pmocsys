import 'dart:async';
import 'dart:io';

import 'package:uuid/uuid.dart';

import 'api_client.dart';
import 'offline_queue_storage.dart';

typedef SyncRecords =
    Future<SyncResult> Function(
      List<Map<String, dynamic>> records,
      String token,
    );

class QueueSyncResult {
  const QueueSyncResult({this.synced = 0, this.pending = 0, this.failed = 0});

  final int synced;
  final int pending;
  final int failed;

  QueueSyncResult add(QueueSyncResult other) => QueueSyncResult(
    synced: synced + other.synced,
    pending: pending + other.pending,
    failed: failed + other.failed,
  );
}

class OfflineSyncService {
  OfflineSyncService({
    OfflineQueueStorage? storage,
    ApiClient? apiClient,
    SyncRecords? syncRecords,
    Uuid? uuid,
  }) : _storage = storage ?? OfflineQueueStorage(),
       _uuid = uuid ?? const Uuid(),
       _syncRecords =
           syncRecords ??
           ((records, token) => (apiClient ?? ApiClient()).syncServices(
             records: records,
             token: token,
           ));

  final OfflineQueueStorage _storage;
  final SyncRecords _syncRecords;
  final Uuid _uuid;

  Future<QueueSyncResult> enqueueAndTry(
    Map<String, dynamic> payload,
    String token,
  ) async {
    final queuedPayload = Map<String, dynamic>.from(payload);
    queuedPayload.putIfAbsent('executionId', _uuid.v4);
    await _storage.enqueue(queuedPayload);
    return syncPending(token);
  }

  Future<QueueSyncResult> syncPending(String token) async {
    var result = const QueueSyncResult();
    final items = await _storage.pendingItems();

    for (final item in items) {
      await _storage.markSyncing(item.id);
      try {
        final response = await _syncRecords([item.payload], token);
        if (response.rejected > 0) {
          await _storage.markFailed(item.id, 'Registro rejeitado pela API.');
          result = result.add(const QueueSyncResult(failed: 1));
        } else {
          await _storage.remove(item.id);
          result = result.add(const QueueSyncResult(synced: 1));
        }
      } on SocketException {
        await _storage.markPending(item.id, 'Sem conexao com a rede.');
        result = result.add(const QueueSyncResult(pending: 1));
      } on TimeoutException {
        await _storage.markPending(item.id, 'Tempo de conexao esgotado.');
        result = result.add(const QueueSyncResult(pending: 1));
      } on ApiException catch (error) {
        await _storage.markFailed(item.id, error.message);
        result = result.add(const QueueSyncResult(failed: 1));
      } catch (error) {
        await _storage.markFailed(item.id, error.toString());
        result = result.add(const QueueSyncResult(failed: 1));
      }
    }

    return result;
  }
}
