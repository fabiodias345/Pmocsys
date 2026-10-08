import 'dart:convert';
import 'dart:math';
import 'dart:typed_data';

import 'package:flutter_secure_storage/flutter_secure_storage.dart';

class OfflineEncryptionKey {
  OfflineEncryptionKey._();

  static const _keyName = 'pmoc_offline_data_key_v1';
  static const _storage = FlutterSecureStorage();
  static Future<String>? _keyFuture;

  static Future<String> databasePassword() => _keyFuture ??= _loadOrCreate();

  static Future<Uint8List> bytes() async =>
      Uint8List.fromList(base64Url.decode(await databasePassword()));

  static Future<String> _loadOrCreate() async {
    try {
      final existing = await _storage.read(key: _keyName);
      if (existing != null) return existing;
      final random = Random.secure();
      final key = List<int>.generate(32, (_) => random.nextInt(256));
      final encoded = base64UrlEncode(key);
      await _storage.write(key: _keyName, value: encoded);
      return encoded;
    } catch (_) {
      _keyFuture = null;
      rethrow;
    }
  }
}
