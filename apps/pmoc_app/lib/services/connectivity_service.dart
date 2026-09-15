import 'dart:async';

import 'package:connectivity_plus/connectivity_plus.dart';

typedef ConnectivityCheck = Future<List<ConnectivityResult>> Function();

class ConnectivityService {
  ConnectivityService({
    Connectivity? connectivity,
    this.connectivityChanges,
    this.checkConnectivity,
  }) : _connectivity = connectivity ?? Connectivity();

  final Connectivity _connectivity;
  final Stream<List<ConnectivityResult>>? connectivityChanges;
  final ConnectivityCheck? checkConnectivity;
  StreamSubscription<List<ConnectivityResult>>? _subscription;
  var _generation = 0;

  Future<void> listen(FutureOr<void> Function() onOnline) async {
    await cancel();
    final generation = _generation;
    _subscription = (connectivityChanges ?? _connectivity.onConnectivityChanged)
        .listen((results) {
          if (_generation == generation && _isOnline(results)) onOnline();
        });
    final results =
        await (checkConnectivity ?? _connectivity.checkConnectivity)();
    if (_generation == generation && _isOnline(results)) {
      await onOnline();
    }
  }

  Future<void> cancel() async {
    _generation += 1;
    await _subscription?.cancel();
    _subscription = null;
  }

  bool _isOnline(List<ConnectivityResult> results) =>
      results.any((result) => result != ConnectivityResult.none);
}
