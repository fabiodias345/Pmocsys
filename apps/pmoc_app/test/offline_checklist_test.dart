import 'dart:async';
import 'dart:io';
import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pmoc_app/features/checklist/checklist_page.dart';
import 'package:pmoc_app/features/checklist/checklist_support.dart';
import 'package:pmoc_app/features/ordens_servico/services_page.dart';
import 'package:pmoc_app/services/api_client.dart';
import 'package:pmoc_app/services/offline_queue_storage.dart';
import 'package:pmoc_app/services/offline_sync_service.dart';
import 'package:geolocator/geolocator.dart' as geo;
import 'package:sqflite_common_ffi/sqflite_ffi.dart';

void main() {
  setUpAll(() {
    sqfliteFfiInit();
    databaseFactory = databaseFactoryFfiNoIsolate;
  });

  testWidgets('conclusao sem rede enfileira antes de fechar e preserva evidencias', (
    tester,
  ) async {
    await _useChecklistSurface(tester);
    final storage = OfflineQueueStorage.forTest();
    addTearDown(storage.close);
    final service = _QueueOnlyOfflineSyncService(storage);
    var completed = false;
    await tester.pumpWidget(_checklistApp(
      service: service,
      submission: _submission(),
      onComplete: () => completed = true,
    ));
    await tester.pump();
    await tester.pump();
    await _pressFilledButton(tester, 'Finalizar servico');
    await tester.pump();
    await _pressFilledButton(tester, 'Confirmar e finalizar');
    await tester.pump();

    await tester.runAsync(() => service.finished);
    await tester.pump();
    final queued = (await storage.pendingItems()).single.payload;
    await tester.pump();
    await tester.pump();

    expect(completed, isTrue);
    expect(find.byType(ChecklistPage), findsNothing);
    expect(find.textContaining('Salvo no aparelho'), findsOneWidget);
    expect(queued['checklistAnswers'], [
      {'fieldId': 1, 'value': true},
    ]);
    expect(queued['photos'], hasLength(1));
    expect(queued['photos'].single['kind'], 'initial_equipment');
    expect(queued['signature'], 'CQ==');
    expect(queued['gps'], isA<Map<String, dynamic>>());
    expect(queued['responsible'], isA<Map<String, dynamic>>());
    expect(queued['robotEvidenceSessionCode'], 'ROBO-42');
  });

  testWidgets('conclusao online mantém confirmação de sincronização', (tester) async {
    await _useChecklistSurface(tester);
    final storage = OfflineQueueStorage.forTest();
    addTearDown(storage.close);
    Map<String, dynamic>? sentPayload;
    final service = _ImmediateOfflineSyncService(
      storage,
      onSync: (records) => sentPayload = records.single,
    );
    await tester.pumpWidget(_checklistApp(
      service: service,
      submission: _submission(),
      onComplete: () {},
    ));
    await tester.pump();
    await tester.pump();
    await _pressFilledButton(tester, 'Finalizar servico');
    await tester.pump();
    await _pressFilledButton(tester, 'Confirmar e finalizar');
    await tester.pump();
    await tester.pump();

    expect(find.textContaining('sincronizado com sucesso'), findsOneWidget);
    expect(await storage.pendingItems(), isEmpty);
    expect(sentPayload?['robotEvidenceSessionCode'], 'ROBO-42');
  });

  testWidgets('modo demonstracao conclui sem submission ou sincronizacao', (tester) async {
    await _useChecklistSurface(tester);
    await tester.pumpWidget(_checklistApp(onComplete: () {}, submission: null));
    await tester.pump();
    await tester.pump();
    await _pressFilledButton(tester, 'Finalizar servico');
    await tester.pump();
    await _pressFilledButton(tester, 'Confirmar e finalizar');
    await tester.pump();

    expect(find.textContaining('concluído localmente'), findsAtLeastNWidgets(1));
    expect(find.byType(ChecklistPage), findsOneWidget);
  });
}

Future<void> _useChecklistSurface(WidgetTester tester) async {
  await tester.binding.setSurfaceSize(const Size(1200, 900));
  addTearDown(() => tester.binding.setSurfaceSize(null));
}

Future<void> _pressFilledButton(WidgetTester tester, String label) async {
  final finder = find.widgetWithText(FilledButton, label);
  expect(finder, findsOneWidget);
  final button = tester.widget<FilledButton>(finder);
  expect(button.onPressed, isNotNull);
  button.onPressed!();
  await tester.pump();
}

Widget _checklistApp({
  OfflineSyncService? service,
  required ChecklistSubmission? submission,
  required VoidCallback onComplete,
}) => MaterialApp(
  home: _ChecklistRouteHost(
    service: service,
    submission: submission,
    onComplete: onComplete,
  ),
);

class _ChecklistRouteHost extends StatefulWidget {
  const _ChecklistRouteHost({
    required this.service,
    required this.submission,
    required this.onComplete,
  });

  final OfflineSyncService? service;
  final ChecklistSubmission? submission;
  final VoidCallback onComplete;

  @override
  State<_ChecklistRouteHost> createState() => _ChecklistRouteHostState();
}

class _ChecklistRouteHostState extends State<_ChecklistRouteHost> {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      Navigator.of(context).push(
        MaterialPageRoute<void>(
          builder: (_) => widget.service == null
              ? _checklistPage(
                  submission: widget.submission,
                  onComplete: widget.onComplete,
                )
              : OfflineSyncScope(
                  service: widget.service!,
                  child: _checklistPage(
                    submission: widget.submission,
                    onComplete: widget.onComplete,
                  ),
                ),
        ),
      );
    });
  }

  @override
  Widget build(BuildContext context) => const Scaffold(
    body: Center(child: Text('Checklist pendente')),
  );
}

Widget _checklistPage({
  required ChecklistSubmission? submission,
  required VoidCallback onComplete,
}) => ChecklistPage(
      service: const ServiceRecord(
        id: 'OS-42',
        equipment: 'Split 24.000 BTU',
        location: 'HU - Sala 102',
        scheduledFor: 'Hoje',
        status: ServiceStatus.pending,
      ),
      checklist: const RouteChecklist(
        id: 1,
        serviceType: 'preventive',
        version: 1,
        fields: [
          ChecklistField(
            id: 1,
            label: 'Equipamento em funcionamento?',
            fieldType: 'yes_no',
            required: true,
          ),
        ],
      ),
      submission: submission,
      evidenceSeed: _evidenceSeed,
      onComplete: onComplete,
    );

ChecklistSubmission _submission() => ChecklistSubmission(
  api: ApiClient(),
  session: const ApiSession(
    token: 'token',
    technician: {'id': 1, 'name': 'Tecnico'},
    team: {'id': 1, 'name': 'Equipe'},
  ),
  orderId: 42,
  equipmentId: 7,
  serviceType: 'preventive',
);

final _evidenceSeed = ChecklistEvidenceSeed(
  initialPhoto: Uint8List.fromList([
    137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82,
    0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0, 0, 0, 31, 21, 196, 137, 0, 0,
    0, 13, 73, 68, 65, 84, 120, 156, 99, 248, 207, 192, 240, 31, 0,
    5, 0, 1, 255, 137, 153, 61, 29, 0, 0, 0, 0, 73, 69, 78, 68,
    174, 66, 96, 130,
  ]),
  signature: Uint8List.fromList([9]),
  gps: geo.Position(
    latitude: -23.31,
    longitude: -51.162,
    timestamp: DateTime.utc(2026, 9, 15, 12),
    accuracy: 5,
    altitude: 0,
    altitudeAccuracy: 0,
    heading: 0,
    headingAccuracy: 0,
    speed: 0,
    speedAccuracy: 0,
  ),
  responsible: ResponsibleRecord(
    status: ResponsibleSignatureStatus.signed,
    name: 'Responsavel',
    badge: '123',
    reason: '',
    signature: Uint8List.fromList([9]),
  ),
  confirmedEpis: {'Oculos de protecao', 'Luvas de protecao', 'Calcado de seguranca', 'Mascara de protecao'},
  yesNoAnswers: {1: true},
  robotEvidenceSessionCode: 'ROBO-42',
);

class _QueueOnlyOfflineSyncService extends OfflineSyncService {
  _QueueOnlyOfflineSyncService(this.queueStorage)
    : super(storage: queueStorage);

  final OfflineQueueStorage queueStorage;
  final _finished = Completer<void>();
  Future<void> get finished => _finished.future;

  @override
  Future<QueueSyncResult> enqueueAndTry(
    Map<String, dynamic> payload,
    String token,
  ) async {
    await queueStorage.enqueue({...payload, 'executionId': 'TEST-42'});
    _finished.complete();
    return const QueueSyncResult(pending: 1);
  }
}

class _ImmediateOfflineSyncService extends OfflineSyncService {
  _ImmediateOfflineSyncService(this.queueStorage, {required this.onSync})
    : super(storage: queueStorage);

  final OfflineQueueStorage queueStorage;
  final void Function(List<Map<String, dynamic>> records) onSync;

  @override
  Future<QueueSyncResult> enqueueAndTry(
    Map<String, dynamic> payload,
    String token,
  ) async {
    onSync([payload]);
    return const QueueSyncResult(synced: 1);
  }
}
