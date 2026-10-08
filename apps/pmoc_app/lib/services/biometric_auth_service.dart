import 'package:local_auth/local_auth.dart';

class BiometricAuthService {
  BiometricAuthService({LocalAuthentication? authentication})
    : _authentication = authentication ?? LocalAuthentication();

  final LocalAuthentication _authentication;

  Future<bool> isAvailable() async {
    try {
      return await _authentication.canCheckBiometrics &&
          await _authentication.isDeviceSupported();
    } catch (_) {
      return false;
    }
  }

  Future<bool> authenticate() async {
    if (!await isAvailable()) return false;
    try {
      return await _authentication.authenticate(
        localizedReason: 'Confirme sua identidade para acessar o PMOC.',
        biometricOnly: true,
        persistAcrossBackgrounding: true,
      );
    } catch (_) {
      return false;
    }
  }

  Future<bool> authenticateWithDeviceCredential() async {
    try {
      return await _authentication.authenticate(
        localizedReason: 'Confirme o PIN, padrão ou senha de desbloqueio do aparelho.',
        biometricOnly: false,
        persistAcrossBackgrounding: true,
      );
    } catch (_) {
      return false;
    }
  }
}
