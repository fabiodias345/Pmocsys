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

  Future<EquipmentCacheSnapshot> read() async {
    final preferences = await SharedPreferences.getInstance();
    final raw = preferences.getString(_itemsKey);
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
      final updatedAtRaw = preferences.getString(_updatedAtKey);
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

  Future<void> write(List<EquipmentRecord> items) async {
    final preferences = await SharedPreferences.getInstance();
    await preferences.setString(
      _itemsKey,
      jsonEncode(items.map((item) => item.toJson()).toList()),
    );
    await preferences.setString(
      _updatedAtKey,
      DateTime.now().toIso8601String(),
    );
  }
}
