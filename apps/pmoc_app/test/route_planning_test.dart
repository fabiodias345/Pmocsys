import 'package:flutter_test/flutter_test.dart';
import 'package:pmoc_app/features/ordens_servico/route_planning.dart';
import 'package:pmoc_app/services/api_client.dart';

RouteOrder order({
  required int id,
  required String qrCode,
  String? fuel,
  String sector = 'UTI',
  String location = '2º andar',
}) => RouteOrder(
  id: id,
  equipmentId: id,
  serviceType: 'hygienization',
  status: 'scheduled',
  scheduledFor: '2026-09-13',
  fuel: fuel ?? 'AC-$id',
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

  test('localiza equipamento pelo FUEL lido do codigo de barras', () {
    final result = findRouteOrderByQr([
      order(id: 1, qrCode: 'HU-001'),
      order(id: 2, qrCode: 'HU-002'),
    ], ' ac-2 ');

    expect(result?.id, 2);
  });

  test('aceita zeros a esquerda somente em FUEL numerico', () {
    final target = order(id: 1, qrCode: 'HU-001', fuel: '1285009');
    expect(orderMatchesQrOrFuel(target, '0001285009'), isTrue);
    expect(orderMatchesQrOrFuel(target, '1285008'), isFalse);
    expect(orderMatchesQrOrFuel(target, ''), isFalse);
    expect(orderMatchesQrOrFuel(target, '000HU-001'), isFalse);
  });

  test('confirma equipamento pelo QR ou pelo FUEL', () {
    final target = order(id: 2, qrCode: 'HU-002');

    expect(orderMatchesQrOrFuel(target, 'hu-002'), isTrue);
    expect(orderMatchesQrOrFuel(target, 'ac-2'), isTrue);
    expect(orderMatchesQrOrFuel(target, 'ac-1'), isFalse);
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
