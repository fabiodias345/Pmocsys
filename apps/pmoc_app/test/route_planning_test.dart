import 'package:flutter_test/flutter_test.dart';
import 'package:pmoc_app/features/ordens_servico/route_planning.dart';
import 'package:pmoc_app/services/api_client.dart';

RouteOrder order({
  required int id,
  required String qrCode,
  String sector = 'UTI',
  String location = '2º andar',
}) => RouteOrder(
  id: id,
  equipmentId: id,
  serviceType: 'hygienization',
  status: 'scheduled',
  scheduledFor: '2026-09-13',
  fuel: 'AC-$id',
  qrCode: qrCode,
  location: location,
  sector: sector,
  criticality: 'medium',
);

void main() {
  test('exibe patrimonio e QR Code no identificador da rota', () {
    final result = routeEquipmentIdentifiers(order(id: 1, qrCode: 'HU-001'));

    expect(result, ['Patrimônio/FUEL: AC-1', 'QR Code: HU-001']);
  });

  test('informa quando a máquina ainda não possui QR Code', () {
    final result = routeEquipmentIdentifiers(order(id: 1, qrCode: ''));

    expect(result.last, 'QR Code: não cadastrado');
  });

  test('localiza equipamento da rota ignorando espacos e maiusculas', () {
    final result = findRouteOrderByQr([
      order(id: 1, qrCode: 'HU-001'),
      order(id: 2, qrCode: 'HU-002'),
    ], '  hu-002 ');

    expect(result?.id, 2);
  });

  test('aceita espacos inseridos no QR cadastrado', () {
    final result = findRouteOrderByQr([
      order(id: 1, qrCode: 'QR - 1000'),
    ], 'QR-1000');

    expect(result?.id, 1);
  });

  test('ordena a rota por setor e local para orientar o tecnico', () {
    final result = sortRouteOrders([
      order(id: 1, qrCode: 'A', sector: 'Maternidade', location: '3º andar'),
      order(id: 2, qrCode: 'B', sector: 'UTI', location: '1º andar'),
      order(id: 3, qrCode: 'C', sector: 'Maternidade', location: '2º andar'),
    ]);

    expect(result.map((item) => item.id), [3, 1, 2]);
  });
}
