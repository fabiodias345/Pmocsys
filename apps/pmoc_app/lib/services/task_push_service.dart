import 'dart:async';

import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/material.dart';

import 'api_client.dart';

class TaskPushService {
  TaskPushService._();
  static final instance = TaskPushService._();

  final openedBatch = ValueNotifier<int?>(null);
  final tasksChanged = ValueNotifier<int>(0);
  final messengerKey = GlobalKey<ScaffoldMessengerState>();
  ApiClient? _api;
  ApiSession? _session;
  bool _ready = false;
  bool _listeningToken = false;

  int? _batchId(RemoteMessage message) =>
      int.tryParse(message.data['batchId'] ?? '');

  Future<void> initialize() async {
    _ready = true;
    FirebaseMessaging.onMessageOpenedApp.listen((message) {
      openedBatch.value = _batchId(message);
      tasksChanged.value++;
    });
    FirebaseMessaging.onMessage.listen((message) {
      tasksChanged.value++;
      final batchId = _batchId(message);
      if (batchId == null) return;
      messengerKey.currentState?.showSnackBar(
        SnackBar(
          content: Text(
            message.notification?.body ?? 'Sua equipe recebeu novas tarefas.',
          ),
          action: SnackBarAction(
            label: 'Ver',
            onPressed: () => openedBatch.value = batchId,
          ),
        ),
      );
    });
    final initial = await FirebaseMessaging.instance.getInitialMessage();
    if (initial != null) openedBatch.value = _batchId(initial);
  }

  Future<void> activate(ApiClient api, ApiSession session) async {
    if (!_ready || session.token == 'demo') return;
    _api = api;
    _session = session;
    try {
      final messaging = FirebaseMessaging.instance;
      await messaging.requestPermission();
      if (!_listeningToken) {
        _listeningToken = true;
        messaging.onTokenRefresh.listen((token) => unawaited(_register(token)));
      }
      final token = await messaging.getToken();
      if (token != null) await _register(token);
    } catch (_) {
      // A falta temporária do Firebase não impede o uso das tarefas no APK.
    }
  }

  Future<void> _register(String token) async {
    final api = _api;
    final session = _session;
    if (api == null || session == null) return;
    try {
      await api.registerPushInstallation(token: session.token, fid: token);
    } catch (_) {
      // A próxima autenticação ou renovação do identificador tenta novamente.
    }
  }
}
