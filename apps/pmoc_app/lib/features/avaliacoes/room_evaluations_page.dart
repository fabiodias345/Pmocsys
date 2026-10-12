import 'dart:async';

import 'package:connectivity_plus/connectivity_plus.dart';
import 'package:flutter/material.dart';

import '../../services/api_client.dart';
import '../../services/offline_store.dart';
import '../../services/offline_sync_service.dart';
import '../checklist/checklist_page.dart';
import '../ordens_servico/services_page.dart';

class RoomEvaluationsPage extends StatefulWidget {
  const RoomEvaluationsPage({
    super.key,
    required this.api,
    required this.session,
    this.showAllOpenTasks = false,
  });

  final ApiClient api;
  final ApiSession session;
  final bool showAllOpenTasks;

  @override
  State<RoomEvaluationsPage> createState() => _RoomEvaluationsPageState();
}

class _RoomEvaluationsPageState extends State<RoomEvaluationsPage>
    with WidgetsBindingObserver {
  DayRoute? _route;
  String? _error;
  Timer? _syncTimer;
  Timer? _routeRefreshTimer;
  bool _loadingRoute = false;
  StreamSubscription<List<ConnectivityResult>>? _connectivitySubscription;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _load();
    _connectivitySubscription = Connectivity().onConnectivityChanged.listen((
      results,
    ) {
      if (results.any((result) => result != ConnectivityResult.none)) {
        _syncPending();
        _load();
      }
    });
    _syncTimer = Timer.periodic(
      const Duration(seconds: 30),
      (_) => _syncPending(),
    );
    _routeRefreshTimer = Timer.periodic(
      const Duration(seconds: 15),
      (_) => _load(),
    );
  }

  @override
  void dispose() {
    _syncTimer?.cancel();
    _routeRefreshTimer?.cancel();
    _connectivitySubscription?.cancel();
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) {
      _syncPending();
      _load();
    }
  }

  Future<void> _syncPending() async {
    try {
      await OfflineSyncService(
        api: widget.api,
        session: widget.session,
      ).syncPending();
    } catch (_) {}
  }

  Future<void> _load() async {
    if (_loadingRoute) return;
    _loadingRoute = true;
    try {
      try {
        final cacheKey = widget.showAllOpenTasks ? 'open_tasks' : _todayKey();
        final cached = await OfflineStore.instance.loadRoute(
          widget.session,
          cacheKey,
        );
        if (mounted && cached != null && _route == null) {
          setState(() {
            _route = cached.route;
            _error = null;
          });
        }
      } catch (_) {}
      try {
        final route = widget.showAllOpenTasks
            ? await widget.api.fetchOpenTasks(token: widget.session.token)
            : await widget.api.fetchRoute(
                date: _todayKey(),
                token: widget.session.token,
              );
        await OfflineStore.instance.saveRoute(
          widget.session,
          route,
          cacheKey: widget.showAllOpenTasks ? 'open_tasks' : null,
        );
        if (mounted) {
          setState(() {
            _route = route;
            _error = null;
          });
        }
      } catch (error) {
        if (mounted && _route == null) {
          setState(() => _error = error.toString());
        }
      }
    } finally {
      _loadingRoute = false;
    }
  }

  Future<void> _open(RoomEvaluationTask task) async {
    var selectedTask = task;
    String? confirmedQr = task.roomQrCode?.trim();
    if (confirmedQr != null && confirmedQr.isNotEmpty) {
      final scannedQr = await Navigator.of(context).push<String>(
        MaterialPageRoute<String>(builder: (_) => const QrScannerPage()),
      );
      if (!mounted || scannedQr == null) return;
      RoomEvaluationTask? matchingTask;
      for (final item
          in _route?.roomEvaluations ?? const <RoomEvaluationTask>[]) {
        final code = item.roomQrCode?.trim();
        if (code != null &&
            code.isNotEmpty &&
            _normalizeQr(code) == _normalizeQr(scannedQr)) {
          matchingTask = item;
          break;
        }
      }
      if (matchingTask == null) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text(
              'Esta sala não está atribuída à equipe na rota de hoje.',
            ),
          ),
        );
        return;
      }
      selectedTask = matchingTask;
      confirmedQr = matchingTask.roomQrCode!.trim();
    }
    final checklist = _route?.checklistFor(selectedTask.evaluationType);
    final service = ServiceRecord(
      id: selectedTask.roomCode,
      equipment: selectedTask.evaluationType == 'pressure'
          ? 'Controle de pressão'
          : 'Qualidade do ar',
      location: '${selectedTask.sector ?? '-'} · ${selectedTask.roomName}',
      scheduledFor: selectedTask.scheduledFor,
      status: ServiceStatus.pending,
    );
    Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => ChecklistPage(
          service: service,
          checklist: checklist,
          submission: ChecklistSubmission(
            api: widget.api,
            session: widget.session,
            orderId: selectedTask.id,
            roomEvaluationId: selectedTask.id,
            equipmentId: null,
            serviceType: selectedTask.evaluationType,
            roomQrCode: confirmedQr,
            executionTeamSnapshot: _route?.executionTeamSnapshot,
          ),
          onComplete: _load,
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final tasks = _route?.roomEvaluations ?? const <RoomEvaluationTask>[];
    return Scaffold(
      appBar: AppBar(title: const Text('Avaliações de salas')),
      body: RefreshIndicator(
        onRefresh: _load,
        child: _error != null
            ? ListView(
                children: [
                  Padding(
                    padding: const EdgeInsets.all(24),
                    child: Text(_error!),
                  ),
                ],
              )
            : tasks.isEmpty
            ? ListView(
                children: const [
                  Padding(
                    padding: EdgeInsets.all(24),
                    child: Text('Nenhuma avaliação de sala para hoje.'),
                  ),
                ],
              )
            : ListView.builder(
                padding: const EdgeInsets.all(16),
                itemCount: tasks.length,
                itemBuilder: (_, index) => _TaskCard(
                  task: tasks[index],
                  onTap: () => _open(tasks[index]),
                ),
              ),
      ),
    );
  }
}

String _normalizeQr(String value) =>
    value.trim().toLowerCase().replaceAll(RegExp(r'\s+'), '');

class _TaskCard extends StatelessWidget {
  const _TaskCard({required this.task, required this.onTap});
  final RoomEvaluationTask task;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => Card(
    child: ListTile(
      leading: Icon(
        task.evaluationType == 'pressure' ? Icons.speed : Icons.cloud_outlined,
      ),
      title: Text(task.roomName),
      subtitle: Text(
        '${task.roomCode} · ${task.sector ?? '-'}\n${task.evaluationType == 'pressure' ? 'Pressão' : 'Qualidade do ar'} · ${task.classification ?? '-'}',
      ),
      isThreeLine: true,
      trailing: const Icon(Icons.chevron_right),
      onTap: onTap,
    ),
  );
}

String _todayKey() {
  final now = DateTime.now();
  return '${now.year}-${now.month.toString().padLeft(2, '0')}-${now.day.toString().padLeft(2, '0')}';
}
