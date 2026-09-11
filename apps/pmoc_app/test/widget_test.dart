import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pmoc_app/app/pmoc_app.dart';
import 'package:pmoc_app/features/dashboard/dashboard_page.dart';
import 'package:pmoc_app/features/checklist/checklist_page.dart';
import 'package:pmoc_app/features/ordens_servico/services_page.dart';
import 'package:pmoc_app/services/api_client.dart';

void main() {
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
      expect(find.text('LIMPEZA DE FILTROS'), findsOneWidget);
      expect(find.text('Finalizar limpeza'), findsOneWidget);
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
}
