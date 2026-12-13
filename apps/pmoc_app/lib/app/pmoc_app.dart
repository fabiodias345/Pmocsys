import 'package:flutter/material.dart';

import '../features/auth/login_page.dart';
import '../features/checklist/checklist_types_page.dart';
import '../features/dashboard/dashboard_page.dart';
import '../features/equipes/team_page.dart';
import '../features/ordens_servico/services_page.dart';
import '../features/ordens_servico/task_notice_page.dart';
import '../features/maquinas/machines_page.dart';
import '../features/relatorios/team_report_page.dart';
import '../features/avaliacoes/room_evaluations_page.dart';
import '../services/api_client.dart';
import '../services/biometric_auth_service.dart';
import '../services/session_storage.dart';
import '../services/task_push_service.dart';
import '../shared/widgets/feature_placeholder_page.dart';
import 'pmoc_theme.dart';

class PmocApp extends StatelessWidget {
  const PmocApp({
    super.key,
    this.remoteAuth = const bool.fromEnvironment(
      'PMOC_REMOTE_AUTH',
      defaultValue: true,
    ),
  });

  final bool remoteAuth;

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      scaffoldMessengerKey: TaskPushService.instance.messengerKey,
      debugShowCheckedModeBanner: false,
      title: 'PMOC',
      theme: PmocTheme.light,
      home: AuthGate(remoteAuth: remoteAuth),
    );
  }
}

class AuthGate extends StatefulWidget {
  const AuthGate({super.key, required this.remoteAuth});

  final bool remoteAuth;

  @override
  State<AuthGate> createState() => _AuthGateState();
}

class _AuthGateState extends State<AuthGate> {
  final _api = ApiClient();
  final _storage = const SessionStorage();
  final _biometric = BiometricAuthService();
  bool _restoring = true;
  ApiSession? _session;
  ApiSession? _pendingBiometricSession;

  @override
  void initState() {
    super.initState();
    TaskPushService.instance.openedBatch.addListener(_openPendingNotice);
    _restore();
  }

  @override
  void dispose() {
    TaskPushService.instance.openedBatch.removeListener(_openPendingNotice);
    super.dispose();
  }

  void _activateSession(ApiSession session) {
    TaskPushService.instance.activate(_api, session);
    WidgetsBinding.instance.addPostFrameCallback((_) => _openPendingNotice());
  }

  void _openPendingNotice() {
    final batchId = TaskPushService.instance.openedBatch.value;
    final session = _session;
    if (!mounted || !widget.remoteAuth || batchId == null || session == null)
      return;
    TaskPushService.instance.openedBatch.value = null;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted || _session == null) return;
      Navigator.of(context).push(
        MaterialPageRoute<void>(
          builder: (_) => TaskNoticePage(
            api: _api,
            session: session,
            batchId: batchId,
            onSessionExpired: () => _expireNoticeSession(batchId),
          ),
        ),
      );
    });
  }

  Future<void> _expireNoticeSession(int batchId) async {
    if (!mounted) return;
    Navigator.of(context).pop();
    setState(() {
      _session = null;
      _pendingBiometricSession = null;
    });
    await _storage.clear();
    TaskPushService.instance.openedBatch.value = batchId;
  }

  Future<void> _restore() async {
    if (widget.remoteAuth) {
      final savedSession = await _storage.read();
      final session = savedSession?.role == 'technician' ? savedSession : null;
      if (savedSession != null && session == null) await _storage.clear();
      if (session != null) {
        final biometricAvailable = await _biometric.isAvailable();
        if (biometricAvailable) {
          final authenticated = await _biometric.authenticate();
          if (!authenticated && mounted) {
            setState(() {
              _pendingBiometricSession = session;
              _restoring = false;
            });
            return;
          }
        } else {
          if (mounted) {
            setState(() {
              _pendingBiometricSession = session;
              _restoring = false;
            });
          }
          return;
        }
      }
      if (session != null && mounted) {
        setState(() {
          _session = session;
          _restoring = false;
        });
        _activateSession(session);
        return;
      }
    }
    if (mounted) setState(() => _restoring = false);
  }

  Future<String?> _submitLogin(String login, String password) async {
    if (!widget.remoteAuth) {
      // Modo demonstração: entra sem API.
      setState(() {
        _session = const ApiSession(
          token: 'demo',
          technician: {'name': 'Técnico (demonstração)', 'id': 0},
          team: {'name': 'Equipe (demonstração)', 'id': 0},
        );
      });
      return null;
    }
    try {
      final session = await _api.loginApp(login: login, password: password);
      try {
        await _storage.save(session);
      } catch (_) {
        return 'Não foi possível salvar o acesso seguro neste aparelho.';
      }
      if (mounted) setState(() => _session = session);
      if (mounted) _activateSession(session);
      return null;
    } on ApiException catch (error) {
      return error.message;
    } catch (_) {
      return 'API indisponível. Verifique o endereço do servidor.';
    }
  }

  Future<void> _lock() async {
    if (!mounted) return;
    setState(() {
      _pendingBiometricSession = widget.remoteAuth ? _session : null;
      _session = null;
    });
  }

  Future<String?> _submitBiometric() async {
    final session = _pendingBiometricSession;
    if (session == null) return 'Nenhuma sessÃ£o biomÃ©trica disponÃ­vel.';
    final authenticated = await _biometric.authenticate();
    if (!authenticated) return 'Biometria nÃ£o confirmada.';
    if (mounted) {
      setState(() {
        _pendingBiometricSession = null;
        _session = session;
      });
      _activateSession(session);
    }
    return null;
  }

  Future<String?> _submitDeviceCredential() async {
    final session = _pendingBiometricSession;
    if (session == null) return 'Sessão offline indisponível.';
    final authenticated = await _biometric.authenticateWithDeviceCredential();
    if (!authenticated) return 'PIN do aparelho não confirmado.';
    if (mounted) {
      setState(() {
        _pendingBiometricSession = null;
        _session = session;
      });
      _activateSession(session);
    }
    return null;
  }

  @override
  Widget build(BuildContext context) {
    if (_restoring) {
      return const Scaffold(body: Center(child: CircularProgressIndicator()));
    }
    final session = _session;
    if (session == null) {
      return LoginPage(
        onSubmit: _submitLogin,
        onBiometric: _pendingBiometricSession == null ? null : _submitBiometric,
        onDeviceCredential: _pendingBiometricSession == null
            ? null
            : _submitDeviceCredential,
      );
    }
    return AppShell(
      api: _api,
      session: session,
      remote: widget.remoteAuth,
      onLogout: _lock,
    );
  }
}

class AppShell extends StatefulWidget {
  const AppShell({
    super.key,
    required this.api,
    required this.session,
    required this.remote,
    required this.onLogout,
  });

  final ApiClient api;
  final ApiSession session;
  final bool remote;
  final Future<void> Function() onLogout;

  @override
  State<AppShell> createState() => _AppShellState();
}

class _AppShellState extends State<AppShell> {
  int _currentIndex = 0;

  void _openServices() => Navigator.of(context).push(
    MaterialPageRoute<void>(
      builder: (_) =>
          ChecklistTypesPage(api: widget.api, session: widget.session),
    ),
  );
  void _openMachines() => Navigator.of(context).push(
    MaterialPageRoute(
      builder: (_) => MachinesPage(
        api: widget.api,
        token: widget.session.token,
        technicianId: widget.session.technician['id']?.toString(),
        teamId: widget.session.team['id']?.toString(),
      ),
    ),
  );

  void _openReports() {
    if (!widget.remote || widget.session.role != 'technician') {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Relatório disponível para equipes técnicas.'),
        ),
      );
      return;
    }
    Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) =>
            TeamReportPage(api: widget.api, session: widget.session),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final pages = <Widget>[
      DashboardPage(
        onOpenServices: _openServices,
        onOpenMachines: _openMachines,
        onOpenReports: _openReports,
        technicianName: widget.session.technicianName,
        teamName: (widget.session.team['name'] as String?) ?? '',
        isDemo: !widget.remote,
        onLogout: widget.onLogout,
      ),
      ServicesPage(api: widget.api, session: widget.session),
      RoomEvaluationsPage(api: widget.api, session: widget.session),
      TeamPage(api: widget.api, session: widget.session, remote: widget.remote),
      const FeaturePlaceholderPage(
        title: 'Mais',
        description:
            'Sincronizacao e configuracoes serao incluidos nas proximas fases.',
        icon: Icons.grid_view_rounded,
      ),
    ];

    return Scaffold(
      backgroundColor: _currentIndex == 0 ? const Color(0xFF060D13) : null,
      body: _currentIndex == 0
          ? pages[0]
          : SafeArea(child: pages[_currentIndex]),
      bottomNavigationBar: _currentIndex == 0
          ? null
          : NavigationBar(
              selectedIndex: _currentIndex,
              onDestinationSelected: (index) =>
                  setState(() => _currentIndex = index),
              destinations: const [
                NavigationDestination(
                  icon: Icon(Icons.home_outlined),
                  selectedIcon: Icon(Icons.home),
                  label: 'Inicio',
                ),
                NavigationDestination(
                  icon: Icon(Icons.assignment_outlined),
                  selectedIcon: Icon(Icons.assignment),
                  label: 'Servicos',
                ),
                NavigationDestination(
                  icon: Icon(Icons.speed_outlined),
                  selectedIcon: Icon(Icons.speed),
                  label: 'Avaliações',
                ),
                NavigationDestination(
                  icon: Icon(Icons.groups_outlined),
                  selectedIcon: Icon(Icons.groups),
                  label: 'Equipe',
                ),
                NavigationDestination(
                  icon: Icon(Icons.grid_view_outlined),
                  selectedIcon: Icon(Icons.grid_view),
                  label: 'Mais',
                ),
              ],
            ),
    );
  }
}
