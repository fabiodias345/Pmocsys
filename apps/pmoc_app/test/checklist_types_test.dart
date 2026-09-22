import 'package:flutter_test/flutter_test.dart';
import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:pmoc_app/features/checklist/checklist_types_page.dart';
import 'package:pmoc_app/features/checklist/checklist_support.dart';
import 'package:pmoc_app/features/checklist/preventive_stages_page.dart';
import 'package:pmoc_app/services/api_client.dart';

void main() {
  test('botao CORRETIVA abre a rota de corretivas', () {
    expect(checklistRouteFilter('CORRETIVA'), 'corrective');
  });

  test('botao DUTOS abre a rota de dutos', () {
    expect(checklistRouteFilter('DUTOS'), 'duct');
  });

  test('captura de foto do checklist usa somente a camera', () {
    expect(checklistPhotoSource(), ImageSource.camera);
  });

  test('botao PREVENTIVA abre a rota anual consolidada', () {
    expect(checklistRouteFilter('PREVENTIVA'), 'preventive');
  });

  test('botao MOVIMENTAÇÃO abre a rota de movimentações', () {
    expect(checklistRouteFilter('MOVIMENTAÇÃO'), 'movement');
  });

  test('botao PRESSAO abre a rota de pressao', () {
    expect(checklistRouteFilter('PRESSÃO'), 'pressure');
  });

  test('botao QUALIDADE DO AR abre a rota QAI', () {
    expect(checklistRouteFilter('QUALIDADE DO AR'), 'air_quality');
  });

  test('botao EXAUSTAO abre a rota de exaustao', () {
    expect(checklistRouteFilter('EXAUSTÃO'), 'exhaust');
  });

  test('botao CORTINA DE AR abre a rota de cortina de ar', () {
    expect(checklistRouteFilter('CORTINA DE AR'), 'air_curtain');
  });

  test('cortina de ar usa a checklist de exaustao', () {
    const exhaustChecklist = RouteChecklist(
      id: 10,
      serviceType: 'exhaust',
      version: 1,
      fields: [],
    );
    const route = DayRoute(
      date: '2026-09-21',
      team: {},
      technician: {},
      orders: [],
      checklists: [exhaustChecklist],
    );

    expect(route.checklistFor('air_curtain'), same(exhaustChecklist));
  });

  testWidgets('preventiva oferece etapas independentes', (tester) async {
    await tester.pumpWidget(
      MaterialApp(
        home: PreventiveStagesPage(
          api: ApiClient(baseUrl: 'http://localhost:3003'),
          session: const ApiSession(token: 'token', technician: {}, team: {}),
        ),
      ),
    );

    expect(find.text('EVAPORADORA'), findsOneWidget);
    expect(find.text('CONDENSADORA'), findsOneWidget);
  });
}
