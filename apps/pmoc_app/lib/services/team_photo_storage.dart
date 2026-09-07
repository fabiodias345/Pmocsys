import 'dart:convert';
import 'dart:typed_data';

import 'package:shared_preferences/shared_preferences.dart';

class StoredTeamPhoto {
  const StoredTeamPhoto({required this.bytes, required this.capturedAt});

  final Uint8List bytes;
  final DateTime capturedAt;
}

class TeamPhotoStorage {
  const TeamPhotoStorage();

  String _key(String memberName) =>
      'team_photo_${base64Url.encode(utf8.encode(memberName))}';

  Future<StoredTeamPhoto?> read(String memberName) async {
    final preferences = await SharedPreferences.getInstance();
    final encoded = preferences.getString(_key(memberName));
    final capturedAt = preferences.getString('${_key(memberName)}_at');
    if (encoded == null || capturedAt == null) return null;
    final date = DateTime.tryParse(capturedAt);
    if (date == null) return null;
    return StoredTeamPhoto(bytes: base64Decode(encoded), capturedAt: date);
  }

  Future<void> save(
    String memberName,
    Uint8List bytes,
    DateTime capturedAt,
  ) async {
    final preferences = await SharedPreferences.getInstance();
    final key = _key(memberName);
    await preferences.setString(key, base64Encode(bytes));
    await preferences.setString('${key}_at', capturedAt.toIso8601String());
  }
}
