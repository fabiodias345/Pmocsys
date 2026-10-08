import 'dart:convert';

import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'api_client.dart';

/// Keeps the bearer token and cached identity encrypted by Android Keystore.
class SessionStorage {
  const SessionStorage();

  static const _sessionKey = 'pmoc_app_session_v2';
  static const _legacyTokenKey = 'pmoc_app_token';
  static const _legacyTechKey = 'pmoc_app_technician';
  static const _legacyTeamKey = 'pmoc_app_team';
  static const _secure = FlutterSecureStorage();

  Future<ApiSession?> read() async {
    try {
      final raw = await _secure.read(key: _sessionKey);
      if (raw != null) return _decode(raw);

      // Migrate existing sessions once, then remove the plaintext copy.
      final preferences = await SharedPreferences.getInstance();
      final token = preferences.getString(_legacyTokenKey);
      final technician = preferences.getString(_legacyTechKey);
      final team = preferences.getString(_legacyTeamKey);
      if (token == null || technician == null || team == null) return null;
      final session = ApiSession(
        token: token,
        technician: Map<String, dynamic>.from(jsonDecode(technician) as Map),
        team: Map<String, dynamic>.from(jsonDecode(team) as Map),
      );
      await save(session);
      await _removeLegacy(preferences);
      return session;
    } catch (_) {
      return null;
    }
  }

  ApiSession _decode(String raw) {
    final data = Map<String, dynamic>.from(jsonDecode(raw) as Map);
    return ApiSession(
      token: data['token'] as String,
      technician: Map<String, dynamic>.from(data['technician'] as Map),
      team: Map<String, dynamic>.from(data['team'] as Map),
    );
  }

  Future<void> save(ApiSession session) async {
    await _secure.write(
      key: _sessionKey,
      value: jsonEncode({
        'token': session.token,
        'technician': session.technician,
        'team': session.team,
      }),
    );
    final preferences = await SharedPreferences.getInstance();
    await _removeLegacy(preferences);
  }

  Future<void> clear() async {
    await _secure.delete(key: _sessionKey);
    final preferences = await SharedPreferences.getInstance();
    await _removeLegacy(preferences);
  }

  Future<void> _removeLegacy(SharedPreferences preferences) async {
    await preferences.remove(_legacyTokenKey);
    await preferences.remove(_legacyTechKey);
    await preferences.remove(_legacyTeamKey);
    await preferences.remove('pmoc_app_biometric_enabled');
  }
}
