import 'package:flutter_test/flutter_test.dart';
import 'package:pmoc_app/features/checklist/checklist_types_page.dart';

void main() {
  test('botao CORRETIVA abre a rota de corretivas', () {
    expect(checklistRouteFilter('CORRETIVA'), 'corrective');
  });

  test('botao DUTOS abre a rota de dutos', () {
    expect(checklistRouteFilter('DUTOS'), 'duct');
  });

  test('botao PREVENTIVA abre a rota anual consolidada', () {
    expect(checklistRouteFilter('PREVENTIVA'), 'preventive');
  });
}
