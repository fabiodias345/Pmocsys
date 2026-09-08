import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pmoc_app/app/pmoc_app.dart';
import 'package:pmoc_app/features/dashboard/dashboard_page.dart';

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
      expect(find.text('Limpeza de filtros'), findsOneWidget);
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
}
