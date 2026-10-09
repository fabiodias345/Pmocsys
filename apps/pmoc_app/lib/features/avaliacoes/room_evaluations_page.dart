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
  });

  final ApiClient api;
  final ApiSession session;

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
        final cached = await OfflineStore.instance.loadRoute(
          widget.session,
          _todayKey(),
        );
        if (mounted && cached != null && _route == null) {
          setState(() {
            _route = cached.route;
            _error = null;
          });
        }
      } catch (_) {}
      try {
        final route = await widget.api.fetchRoute(
          date: _todayKey(),
          token: widget.session.token,
        );
        await OfflineStore.instance.saveRoute(widget.session, route);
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

  void _open(RoomEvaluationTask task) {
    final checklist = _route?.checklistFor(task.evaluationType);
    final service = ServiceRecord(
      id: task.roomCode,
      equipment: task.evaluationType == 'pressure'
          ? 'Controle de pressão'
          : 'Qualidade do ar',
      location: '${task.sector ?? '-'} · ${task.roomName}',
      scheduledFor: task.scheduledFor,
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
            orderId: task.id,
            roomEvaluationId: task.id,
            equipmentId: null,
            serviceType: task.evaluationType,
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
