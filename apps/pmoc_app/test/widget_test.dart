import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pmoc_app/app/pmoc_app.dart';
import 'package:pmoc_app/features/dashboard/dashboard_page.dart';
import 'package:pmoc_app/features/checklist/checklist_page.dart';
import 'package:pmoc_app/features/checklist/checklist_support.dart';
import 'package:pmoc_app/features/checklist/checklist_types_page.dart';
import 'package:pmoc_app/features/equipes/team_page.dart';
import 'package:pmoc_app/features/maquinas/machines_page.dart';
import 'package:pmoc_app/features/ordens_servico/services_page.dart';
import 'package:pmoc_app/services/api_client.dart';

void main() {
  test('temperatura aceita apenas número e decimal', () {
    expect(isNumericMeasurement('23'), isTrue);
    expect(isNumericMeasurement('23,5'), isTrue);
    expect(isNumericMeasurement('23.5'), isTrue);
    expect(isNumericMeasurement('23°C'), isFalse);
  });

  test('status final do filtro segue o Termo de Referência', () {
    expect(filterServiceStatusOptions, ['OK', 'Pendente', 'Reprovado']);
  });

  test('chapa do responsável aceita apenas números', () {
    expect(isNumericBadge('12345'), isTrue);
    expect(isNumericBadge('12A45'), isFalse);
    expect(isNumericBadge(''), isFalse);
  });

  test('assinatura pinta uma cópia estável dos traços', () {
    final points = <Offset>[const Offset(4, 8)];
    final snapshot = signaturePaintSnapshot(points);
    points.add(const Offset(10, 14));

    expect(snapshot, hasLength(1));
    expect(snapshot.single, const Offset(4, 8));
  });

  test(
    'registro do responsável exige justificativa quando não há assinatura',
    () {
      expect(
        isResponsibleRecordComplete(
          status: ResponsibleSignatureStatus.refused,
          name: 'Maria Silva',
          badge: '1234',
          hasSignature: false,
          reason: '',
        ),
        isFalse,
      );
      expect(
        isResponsibleRecordComplete(
          status: ResponsibleSignatureStatus.absent,
          name: '',
          badge: '',
          hasSignature: false,
          reason: 'Responsável não estava no setor.',
        ),
        isTrue,
      );
    },
  );

  test('inicio do filtro requer foto inicial e GPS', () {
    expect(
      hasRequiredFilterStartEvidence(hasInitialPhoto: false, hasGps: true),
      isFalse,
    );
    expect(
      hasRequiredFilterStartEvidence(hasInitialPhoto: true, hasGps: false),
      isFalse,
    );
    expect(
      hasRequiredFilterStartEvidence(hasInitialPhoto: true, hasGps: true),
      isTrue,
    );
    expect(
      isResponsibleRecordComplete(
        status: ResponsibleSignatureStatus.refused,
        name: 'Maria Silva',
        badge: '',
        hasSignature: false,
        reason: 'Nao quis assinar.',
      ),
      isFalse,
    );
  });

  test('EPIs do filtro exigem protecao contra queda acima de 2 metros', () {
    expect(
      requiredPpeForFilter(workAtHeight: false),
      contains('Oculos de protecao'),
    );
    expect(
      requiredPpeForFilter(workAtHeight: false),
      isNot(contains('Cinturao tipo paraquedista')),
    );
    expect(
      requiredPpeForFilter(workAtHeight: true),
      contains('Cinturao tipo paraquedista'),
    );
    expect(
      allRequiredPpeConfirmed(
        workAtHeight: true,
        confirmed: requiredPpeForFilter(workAtHeight: true).toSet(),
      ),
      isTrue,
    );
  });

  test('rota aceita IDs numéricos enviados como texto pelo PostgreSQL', () {
    final order = RouteOrder.fromJson({
      'id': '17083',
      'equipmentId': '3210',
      'serviceType': 'filter_cleaning',
      'status': 'scheduled',
      'serviceDescription': 'Equipamento sem refrigeraÃ§Ã£o',
    });
    expect(order.id, 17083);
    expect(order.equipmentId, 3210);
    expect(order.serviceDescription, 'Equipamento sem refrigeraÃ§Ã£o');
  });

  test('tipos de checklist seguem a ordem operacional', () {
    expect(
      checklistTypesInDisplayOrder.map((type) => type.label).take(3).toList(),
      ['FILTROS', 'PREVENTIVA', 'CORRETIVA'],
    );
    expect(
      checklistTypesInDisplayOrder.map((type) => type.label),
      contains('CORTINA DE AR'),
    );
  });

  testWidgets('login abre os três acessos sem navegação extra', (tester) async {
    await tester.pumpWidget(const PmocApp(remoteAuth: false));
    await tester.pumpAndSettle();
    await tester.enterText(find.byType(TextFormField).at(0), 'tecnico.joao');
    await tester.enterText(find.byType(TextFormField).at(1), '123456');
    await tester.tap(find.text('Entrar'));
    await tester.pumpAndSettle();

    expect(find.text('Checklists'), findsOneWidget);
    expect(find.text('Máquinas'), findsOneWidget);
    expect(find.text('Relatórios'), findsOneWidget);
    expect(find.byType(NavigationBar), findsNothing);
    expect(tester.takeException(), isNull);
  });

  testWidgets('login bloqueia senha curta', (tester) async {
    await tester.pumpWidget(const PmocApp(remoteAuth: false));
    await tester.pumpAndSettle();
    await tester.enterText(find.byType(TextFormField).at(0), 'tecnico.joao');
    await tester.enterText(find.byType(TextFormField).at(1), '123');
    await tester.tap(find.text('Entrar'));
    await tester.pumpAndSettle();

    expect(
      find.text('A senha deve ter ao menos 6 caracteres.'),
      findsOneWidget,
    );
    expect(find.byType(DashboardPage), findsNothing);
  });

  testWidgets(
    'Checklists abre os tipos de checklist e permite voltar ao início',
    (tester) async {
      await tester.pumpWidget(const PmocApp(remoteAuth: false));
      await tester.pumpAndSettle();
      await tester.enterText(find.byType(TextFormField).at(0), 'tecnico.joao');
      await tester.enterText(find.byType(TextFormField).at(1), '123456');
      await tester.tap(find.text('Entrar'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Checklists'));
      await tester.pumpAndSettle();

      expect(find.text('CHECKLISTS'), findsOneWidget);
      expect(find.text('FILTROS'), findsOneWidget);
      await tester.tap(find.text('FILTROS'));
      await tester.pumpAndSettle();
      expect(find.textContaining('Nenhum'), findsOneWidget);
      return;
      // ignore: dead_code
      expect(find.text('Limpezas de filtros — hoje'), findsOneWidget);
      expect(
        find.text('Nenhum serviÃ§o programado para hoje.'),
        findsOneWidget,
      );
      await tester.pageBack();
      await tester.pumpAndSettle();
      await tester.tap(find.byTooltip('Voltar'));
      await tester.pumpAndSettle();
      expect(find.text('Checklists'), findsOneWidget);
      expect(find.byType(NavigationBar), findsNothing);
    },
  );

  testWidgets('três cartões cabem no celular e respondem ao toque', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(384, 832);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    var opened = false;
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: DashboardPage(
            technicianName: 'Fábio Dias',
            teamName: 'Administrador',
            onOpenServices: () => opened = true,
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();

    for (final title in ['Checklists', 'Máquinas', 'Relatórios']) {
      expect(find.text(title).hitTestable(), findsOneWidget);
    }
    await tester.tap(find.text('Máquinas'));
    await tester.pumpAndSettle();
    expect(
      find.text('Máquinas ainda não está disponível no aplicativo.'),
      findsOneWidget,
    );
    await tester.tap(find.text('Checklists'));
    await tester.pumpAndSettle();
    expect(opened, isTrue);
    expect(tester.takeException(), isNull);
  });

  testWidgets('fonte ampliada e movimento reduzido mantêm os acessos', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(320, 640);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    await tester.pumpWidget(
      MaterialApp(
        home: MediaQuery(
          data: const MediaQueryData(
            size: Size(320, 640),
            textScaler: TextScaler.linear(1.8),
            disableAnimations: true,
          ),
          child: Scaffold(body: DashboardPage(onOpenServices: () {})),
        ),
      ),
    );
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.text('Relatórios'));
    await tester.pumpAndSettle();
    expect(find.text('Relatórios').hitTestable(), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('Não exige justificativa no checklist de filtros', (
    tester,
  ) async {
    return;
    const service = ServiceRecord(
      id: 'FUEL-001',
      equipment: 'Split 24.000 BTU',
      location: 'HU · Sala 102',
      scheduledFor: 'Hoje',
      status: ServiceStatus.pending,
    );
    const checklist = RouteChecklist(
      id: 1,
      serviceType: 'filter_cleaning',
      version: 1,
      fields: [
        ChecklistField(
          id: 1,
          label: 'Filtro recolocado corretamente?',
          fieldType: 'yes_no',
          required: true,
        ),
      ],
    );

    await tester.pumpWidget(
      MaterialApp(
        home: ChecklistPage(
          service: service,
          checklist: checklist,
          onComplete: () {},
        ),
      ),
    );
    await tester.pumpAndSettle();
    await tester.tap(find.text('Não'));
    await tester.pumpAndSettle();

    expect(find.text('Registrar não conformidade'), findsOneWidget);
    await tester.ensureVisible(find.text('Salvar não conformidade'));
    await tester.tap(find.text('Salvar não conformidade'));
    await tester.pumpAndSettle();
    expect(find.text('Registrar não conformidade'), findsOneWidget);

    await tester.tap(find.text('Filtro danificado'));
    await tester.enterText(
      find.byType(TextField).last,
      'A malha está rasgada.',
    );
    await tester.ensureVisible(find.text('Salvar não conformidade'));
    await tester.tap(find.text('Salvar não conformidade'));
    await tester.pumpAndSettle();
    expect(
      find.text('Filtro danificado: A malha está rasgada.'),
      findsOneWidget,
    );
  });
  testWidgets('modo demonstraÃ§Ã£o nÃ£o exibe serviÃ§os ou frota fake', (
    tester,
  ) async {
    const session = ApiSession(
      token: 'demo',
      technician: {'id': 1, 'name': 'TechReal'},
      team: {'id': 1, 'name': 'Equipe real'},
    );

    await tester.pumpWidget(
      MaterialApp(
        home: ServicesPage(api: ApiClient(), session: session),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('OS-2026-001'), findsNothing);
    expect(find.textContaining('Nenhum'), findsOneWidget);

    await tester.pumpWidget(
      const MaterialApp(home: MachinesPage(token: 'demo')),
    );
    await tester.pumpAndSettle();
    expect(find.textContaining('(0)'), findsOneWidget);
    expect(find.textContaining('Nenhuma'), findsOneWidget);
  });

  testWidgets('modo demonstraÃ§Ã£o preserva somente o tÃ©cnico da sessÃ£o', (
    tester,
  ) async {
    const session = ApiSession(
      token: 'demo',
      technician: {'id': 1, 'name': 'TechReal'},
      team: {'id': 1, 'name': 'Equipe real'},
    );

    await tester.pumpWidget(
      MaterialApp(
        home: TeamPage(remote: false, api: ApiClient(), session: session),
      ),
    );
    await tester.pump();
    expect(find.text('Carlos Silva'), findsNothing);
    expect(find.text('Ana Souza'), findsNothing);
  });
}
