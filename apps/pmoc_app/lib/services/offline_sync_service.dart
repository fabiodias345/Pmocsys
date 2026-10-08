import 'dart:convert';

import 'api_client.dart';
import 'offline_store.dart';
import 'offline_media_store.dart';

class OfflineSyncService {
  OfflineSyncService({required this.api, required this.session});
  final ApiClient api;
  final ApiSession session;
  static bool _running = false;

  Future<void> syncPending() async {
    if (_running) return;
    _running = true;
    try {
      final store = OfflineStore.instance;
      final items = await store.pending(session);
      for (final item in items) {
        final executionId = item['execution_id']! as String;
        try {
          await store.updateOutbox(session, executionId, 'sending');
          final record =
              jsonDecode(item['payload']! as String) as Map<String, dynamic>;
          record['clientExecutionId'] = executionId;
          final mediaStore = OfflineMediaStore();
          if (_requiresRobotEvidenceSession(record) &&
              record['robotEvidenceEmailStatus'] != 'sent' &&
              record['equipmentId'] is num) {
            final evidence = await api.createRobotEvidenceSession(
              token: session.token,
              orderId: (record['orderId'] as num).toInt(),
              equipmentId: (record['equipmentId'] as num).toInt(),
              clientExecutionId: executionId,
              sessionCode: record['robotEvidenceSessionCode']?.toString(),
            );
            record['robotEvidenceSessionCode'] = evidence.code;
            record['robotEvidenceUploadUrl'] = evidence.uploadUrl;
            record['robotEvidenceEmailStatus'] = evidence.emailStatus;
            await store.updateOutboxPayload(session, executionId, record);
          }
          final hydrated = await mediaStore.restoreRecord(record);
          final result = await api.syncServices(
            records: [hydrated],
            token: session.token,
          );
          final itemResult = result.results.firstWhere(
            (entry) =>
                entry['orderId']?.toString() == item['order_id'].toString(),
            orElse: () => const <String, dynamic>{},
          );
          switch (itemResult['status']) {
            case 'synced':
              await store.removeSynced(session, executionId);
              await mediaStore.deleteExecution(executionId);
              break;
            case 'rejected':
              await store.updateOutbox(
                session,
                executionId,
                'rejected',
                reason: itemResult['reason']?.toString(),
              );
              break;
            default:
              await store.updateOutbox(
                session,
                executionId,
                'pending',
                reason: itemResult['reason']?.toString(),
              );
              break;
          }
        } catch (error) {
          await store.updateOutbox(
            session,
            executionId,
            'pending',
            reason: error.toString(),
          );
          break;
        }
      }
    } finally {
      _running = false;
    }
  }

  bool _requiresRobotEvidenceSession(Map<String, dynamic> record) =>
      record['serviceType'] == 'duct' &&
      (record['checklistAnswers'] as List? ?? const []).whereType<Map>().any(
        (answer) =>
            answer['value'] == true &&
            answer['label']?.toString().toLowerCase().contains('limpeza') ==
                true &&
            answer['label']?.toString().toLowerCase().contains('rob') == true,
      );
}
