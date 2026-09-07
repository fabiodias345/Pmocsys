import 'dart:convert';

import 'package:shared_preferences/shared_preferences.dart';

import 'api_client.dart';

/// Persiste a sessão do técnico (token + cadastro + equipe) no aparelho,
/// para o APK abrir direto na rota do dia sem novo login.
class SessionStorage {
  const SessionStorage();

  static const _tokenKey = 'pmoc_app_token';
  static const _techKey = 'pmoc_app_technician';
  static const _teamKey = 'pmoc_app_team';
  static const _biometricKey = 'pmoc_app_biometric_enabled';

  Future<ApiSession?> read() async {
    final preferences = await SharedPreferences.getInstance();
    final token = preferences.getString(_tokenKey);
    final technician = preferences.getString(_techKey);
    final team = preferences.getString(_teamKey);
    if (token == null || technician == null || team == null) return null;
    try {
      return ApiSession(
        token: token,
        technician: Map<String, dynamic>.from(jsonDecode(technician) as Map),
        team: Map<String, dynamic>.from(jsonDecode(team) as Map),
      );
    } catch (_) {
      await clear();
      return null;
    }
  }

  Future<void> save(ApiSession session) async {
    final preferences = await SharedPreferences.getInstance();
    await preferences.setString(_tokenKey, session.token);
    await preferences.setString(_techKey, jsonEncode(session.technician));
    await preferences.setString(_teamKey, jsonEncode(session.team));
  }

  Future<void> clear() async {
    final preferences = await SharedPreferences.getInstance();
    await preferences.remove(_tokenKey);
    await preferences.remove(_techKey);
    await preferences.remove(_teamKey);
    await preferences.remove(_biometricKey);
  }

  Future<bool> isBiometricEnabled() async {
    final preferences = await SharedPreferences.getInstance();
    return preferences.getBool(_biometricKey) ?? false;
  }

  Future<void> setBiometricEnabled(bool enabled) async {
    final preferences = await SharedPreferences.getInstance();
    await preferences.setBool(_biometricKey, enabled);
  }
}
