import 'dart:async';

import 'package:connectivity_plus/connectivity_plus.dart';

class ConnectivityService {
  ConnectivityService({Connectivity? connectivity})
    : _connectivity = connectivity ?? Connectivity();

  final Connectivity _connectivity;
  StreamSubscription<List<ConnectivityResult>>? _subscription;

  Future<void> listen(FutureOr<void> Function() onOnline) async {
    await cancel();
    _subscription = _connectivity.onConnectivityChanged.listen((results) {
      if (_isOnline(results)) onOnline();
    });
    if (_isOnline(await _connectivity.checkConnectivity())) onOnline();
  }

  Future<void> cancel() async {
    await _subscription?.cancel();
    _subscription = null;
  }

  bool _isOnline(List<ConnectivityResult> results) =>
      results.any((result) => result != ConnectivityResult.none);
}
