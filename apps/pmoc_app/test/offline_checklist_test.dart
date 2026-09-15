import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:pmoc_app/features/checklist/checklist_page.dart';
import 'package:pmoc_app/services/offline_queue_storage.dart';
import 'package:pmoc_app/services/offline_sync_service.dart';
import 'package:sqflite_common_ffi/sqflite_ffi.dart';

void main() {
  setUpAll(() {
    sqfliteFfiInit();
    databaseFactory = databaseFactoryFfi;
  });

  test('conclusao indisponivel preserva o payload completo na fila', () async {
    final storage = OfflineQueueStorage.forTest();
    addTearDown(storage.close);
    final service = OfflineSyncService(
      storage: storage,
      syncRecords: (_, __) => throw const SocketException('sem rede'),
    );
    final payload = <String, dynamic>{
      'orderId': 42,
      'equipmentId': 7,
      'serviceType': 'filter_cleaning',
      'startedAt': '2026-09-15T12:00:00.000Z',
      'completedAt': '2026-09-15T12:30:00.000Z',
      'checklistAnswers': [
        {'fieldId': 1, 'value': true},
      ],
      'photos': [
        {'kind': 'dirty_filter', 'data': 'aW1hZ2U=', 'mimeType': 'image/jpeg'},
      ],
      'signature': 'c2lnbmF0dXJl',
      'gps': {
        'latitude': -23.310,
        'longitude': -51.162,
        'accuracyMeters': 5.0,
        'capturedAt': '2026-09-15T12:00:00.000Z',
      },
      'responsible': {
        'name': 'Responsavel',
        'badge': '123',
        'status': 'approved',
        'reason': null,
        'recordedAt': '2026-09-15T12:30:00.000Z',
      },
      'robotEvidenceSessionCode': 'ROBO-42',
    };

    final result = await completeChecklistSubmission(
      offlineSyncService: service,
      payload: payload,
      token: 'token',
    );
    final queued = (await storage.pendingItems()).single.payload;

    expect(result.pending, 1);
    expect(queued['checklistAnswers'], payload['checklistAnswers']);
    expect(queued['photos'], payload['photos']);
    expect(queued['signature'], payload['signature']);
    expect(queued['gps'], payload['gps']);
    expect(queued['responsible'], payload['responsible']);
    expect(queued['robotEvidenceSessionCode'], 'ROBO-42');
  });
}
