import '../../services/api_client.dart';

String normalizeQr(String value) =>
    value.trim().toLowerCase().replaceAll(RegExp(r'\s+'), '');

bool orderMatchesQrOrFuel(RouteOrder order, String scannedCode) {
  final normalized = normalizeQr(scannedCode);
  if (normalized.isEmpty) return false;
  if ([
    order.qrCode,
    order.fuel,
  ].any((value) => value != null && normalizeQr(value) == normalized)) {
    return true;
  }
  final fuel = normalizeQr(order.fuel ?? '');
  final digits = RegExp(r'^\d+$');
  return digits.hasMatch(fuel) &&
      digits.hasMatch(normalized) &&
      fuel.replaceFirst(RegExp(r'^0+'), '') ==
          normalized.replaceFirst(RegExp(r'^0+'), '');
}

RouteOrder? findRouteOrderByQr(List<RouteOrder> orders, String scannedQr) {
  final normalized = normalizeQr(scannedQr);
  if (normalized.isEmpty) return null;
  for (final order in orders) {
    if (orderMatchesQrOrFuel(order, scannedQr)) return order;
  }
  return null;
}

List<RouteOrder> sortRouteOrders(Iterable<RouteOrder> orders) {
  final result = orders.toList();
  result.sort((a, b) {
    final sector = _locationPart(a.sector).compareTo(_locationPart(b.sector));
    if (sector != 0) return sector;
    final location = _locationPart(
      a.location,
    ).compareTo(_locationPart(b.location));
    if (location != 0) return location;
    return (a.fuel ?? '').compareTo(b.fuel ?? '');
  });
  return result;
}

String routeGroupLabel(RouteOrder order) {
  final sector = order.sector?.trim();
  final location = order.location?.trim();
  if (sector?.isNotEmpty == true && location?.isNotEmpty == true) {
    return '$sector · $location';
  }
  return (sector?.isNotEmpty == true ? sector : location) ??
      'Local não informado';
}

List<String> routeEquipmentIdentifiers(RouteOrder order) => [
  'Patrimônio/FUEL: ${_displayValue(order.fuel)}',
  'QR Code: ${_displayValue(order.qrCode, fallback: 'não cadastrado')}',
];

String _locationPart(String? value) => value?.trim().toLowerCase() ?? '';

String _displayValue(String? value, {String fallback = '-'}) {
  final text = value?.trim() ?? '';
  return text.isEmpty ? fallback : text;
}
