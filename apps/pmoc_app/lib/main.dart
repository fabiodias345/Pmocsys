import 'package:flutter/widgets.dart';
import 'package:firebase_core/firebase_core.dart';

import 'app/pmoc_app.dart';
import 'services/task_push_service.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  const projectId = String.fromEnvironment('PMOC_FIREBASE_PROJECT_ID');
  const appId = String.fromEnvironment('PMOC_FIREBASE_APP_ID');
  const apiKey = String.fromEnvironment('PMOC_FIREBASE_API_KEY');
  const senderId = String.fromEnvironment('PMOC_FIREBASE_SENDER_ID');
  if (projectId.isNotEmpty && appId.isNotEmpty && apiKey.isNotEmpty && senderId.isNotEmpty) {
    try {
      await Firebase.initializeApp(options: const FirebaseOptions(
        projectId: projectId,
        appId: appId,
        apiKey: apiKey,
        messagingSenderId: senderId,
      ));
      await TaskPushService.instance.initialize();
    } catch (_) {
      // O app permanece acessível caso a configuração do push falhe.
    }
  }
  runApp(const PmocApp());
}
