import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pmoc_app/features/checklist/checklist_page.dart';
import 'package:pmoc_app/features/ordens_servico/services_page.dart';
import 'package:pmoc_app/services/api_client.dart';

void main() {
  testWidgets('QAI exibe a assinatura do encarregado', (tester) async {
    const service = ServiceRecord(
      id: 'QAI-001',
      equipment: 'Ambiente de teste',
      location: 'Sala 101',
      scheduledFor: 'Hoje',
      status: ServiceStatus.pending,
    );
    const checklist = RouteChecklist(
      id: 1,
      serviceType: 'air_quality',
      version: 1,
      fields: [
        ChecklistField(id: 1, label: 'Sala', fieldType: 'text', required: true),
        ChecklistField(
          id: 2,
          label: 'Ponto de coleta',
          fieldType: 'text',
          required: true,
        ),
        ChecklistField(
          id: 3,
          label: 'Tipo de coleta',
          fieldType: 'status',
          required: true,
        ),
        ChecklistField(
          id: 4,
          label: 'CO2 (ppm)',
          fieldType: 'number',
          required: true,
        ),
        ChecklistField(
          id: 5,
          label: 'Umidade relativa (%)',
          fieldType: 'number',
          required: true,
        ),
        ChecklistField(
          id: 6,
          label: 'Temperatura (°C)',
          fieldType: 'number',
          required: true,
        ),
        ChecklistField(
          id: 7,
          label: 'Velocidade do ar (m/s)',
          fieldType: 'number',
          required: true,
        ),
        ChecklistField(
          id: 8,
          label: 'Material particulado',
          fieldType: 'status',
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
    await tester.pump(const Duration(seconds: 1));
    await tester.drag(find.byType(ListView), const Offset(0, -1200));
    await tester.pump();

    expect(find.text('Assinatura do encarregado'), findsOneWidget);
  });
}
