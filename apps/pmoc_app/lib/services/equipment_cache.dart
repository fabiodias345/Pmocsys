import 'dart:convert';

import 'package:shared_preferences/shared_preferences.dart';

import 'api_client.dart';

class EquipmentCacheSnapshot {
  const EquipmentCacheSnapshot({required this.items, this.updatedAt});

  final List<EquipmentRecord> items;
  final DateTime? updatedAt;
}

class EquipmentCache {
  const EquipmentCache();

  static const _itemsKey = 'equipment_cache.items';
  static const _updatedAtKey = 'equipment_cache.updated_at';

  Future<EquipmentCacheSnapshot> read(String scope) async {
    final preferences = await SharedPreferences.getInstance();
    final raw = preferences.getString('$_itemsKey.$scope');
    if (raw == null || raw.isEmpty) {
      return const EquipmentCacheSnapshot(items: []);
    }
    try {
      final decoded = jsonDecode(raw);
      final items = decoded is List
          ? decoded
                .whereType<Map>()
                .map(
                  (item) =>
                      EquipmentRecord.fromJson(Map<String, dynamic>.from(item)),
                )
                .toList()
          : <EquipmentRecord>[];
      final updatedAtRaw = preferences.getString('$_updatedAtKey.$scope');
      return EquipmentCacheSnapshot(
        items: items,
        updatedAt: updatedAtRaw == null
            ? null
            : DateTime.tryParse(updatedAtRaw),
      );
    } on FormatException {
      return const EquipmentCacheSnapshot(items: []);
    }
  }

  Future<void> write(String scope, List<EquipmentRecord> items) async {
    final preferences = await SharedPreferences.getInstance();
    await preferences.setString(
      '$_itemsKey.$scope',
      jsonEncode(items.map((item) => item.toJson()).toList()),
    );
    await preferences.setString(
      '$_updatedAtKey.$scope',
      DateTime.now().toIso8601String(),
    );
  }
}
