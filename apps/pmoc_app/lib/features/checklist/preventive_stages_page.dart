import 'package:flutter/material.dart';

import '../../services/api_client.dart';
import '../../services/offline_store.dart';
import '../../services/task_push_service.dart';
import '../ordens_servico/services_page.dart';

class PreventiveStagesPage extends StatefulWidget {
  const PreventiveStagesPage({
    super.key,
    required this.api,
    required this.session,
  });

  final ApiClient api;
  final ApiSession session;

  @override
  State<PreventiveStagesPage> createState() => _PreventiveStagesPageState();
}

class _PreventiveStagesPageState extends State<PreventiveStagesPage>
    with WidgetsBindingObserver {
  DayRoute? _tasks;
  bool _stale = false;
  bool _loading = true;
  bool _failed = false;

  ApiClient get api => widget.api;
  ApiSession get session => widget.session;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    TaskPushService.instance.tasksChanged.addListener(_loadTasks);
    _loadTasks();
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    TaskPushService.instance.tasksChanged.removeListener(_loadTasks);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) _loadTasks();
  }

  Future<void> _loadTasks() async {
    if (session.token == 'demo') {
      if (mounted) setState(() => _loading = false);
      return;
    }
    final cached = await OfflineStore.instance.loadRoute(session, 'open_tasks');
    if (mounted && cached != null && _tasks == null) {
      setState(() {
        _tasks = cached.route;
        _stale = true;
      });
    }
    try {
      final tasks = await api.fetchOpenTasks(token: session.token);
      await OfflineStore.instance.saveRoute(
        session,
        tasks,
        cacheKey: 'open_tasks',
      );
      if (mounted)
        setState(() {
          _tasks = tasks;
          _stale = false;
          _loading = false;
          _failed = false;
        });
    } catch (_) {
      if (mounted)
        setState(() {
          _stale = _tasks != null;
          _loading = false;
          _failed = _tasks == null;
        });
    }
  }

  int _count(String type) =>
      _tasks?.orders.where((order) => order.serviceType == type).length ?? 0;

  Future<void> _openStage(BuildContext context, String serviceType) async {
    await Navigator.of(context).push<void>(
      MaterialPageRoute<void>(
        builder: (_) => ServicesPage(
          api: api,
          session: session,
          serviceTypeFilter: serviceType,
        ),
      ),
    );
    await _loadTasks();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: const Color(0xFF060D18),
      body: SafeArea(
        child: Column(
          children: [
            _header(context),
            Expanded(
              child: ListView(
                padding: const EdgeInsets.fromLTRB(24, 24, 24, 24),
                children: [
                  const Text(
                    'PREVENTIVA ANUAL',
                    style: TextStyle(
                      color: Colors.white,
                      fontSize: 24,
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                  const SizedBox(height: 8),
                  const Text(
                    'Escolha a unidade que será executada. Cada etapa possui checklist e evidências próprios.',
                    style: TextStyle(color: Color(0xFFB7C0CC), height: 1.4),
                  ),
                  const SizedBox(height: 24),
                  if (_loading) const LinearProgressIndicator(),
                  if (_failed)
                    const Padding(
                      padding: EdgeInsets.only(bottom: 12),
                      child: Text(
                        'Não foi possível atualizar as tarefas preventivas.',
                        style: TextStyle(color: Color(0xFFFFC4B8)),
                      ),
                    ),
                  if (_stale)
                    const Padding(
                      padding: EdgeInsets.only(bottom: 8),
                      child: Text(
                        'Contagem salva; pode estar desatualizada.',
                        style: TextStyle(color: Color(0xFFB7C0CC)),
                      ),
                    ),
                  _StageCard(
                    title: 'EVAPORADORA',
                    description: 'Higienização da unidade interna',
                    icon: Icons.ac_unit_rounded,
                    color: const Color(0xFF42A5FF),
                    count: _count('hygienization'),
                    onTap: () => _openStage(context, 'hygienization'),
                  ),
                  const SizedBox(height: 14),
                  _StageCard(
                    title: 'CONDENSADORA',
                    description: 'Limpeza anual da unidade externa',
                    icon: Icons.outdoor_grill_rounded,
                    color: const Color(0xFF45D39A),
                    count: _count('condenser_cleaning'),
                    onTap: () => _openStage(context, 'condenser_cleaning'),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _header(BuildContext context) => Container(
    height: 92,
    padding: const EdgeInsets.symmetric(horizontal: 20),
    decoration: const BoxDecoration(
      border: Border(bottom: BorderSide(color: Color(0xFF263244))),
    ),
    child: Stack(
      alignment: Alignment.center,
      children: [
        Align(
          alignment: Alignment.centerLeft,
          child: IconButton(
            onPressed: () => Navigator.of(context).pop(),
            icon: const Icon(Icons.arrow_back_rounded),
            color: const Color(0xFFE9E7EF),
            tooltip: 'Voltar',
          ),
        ),
        const Text(
          'PREVENTIVA',
          style: TextStyle(
            color: Color(0xFFF2F0F5),
            fontFamily: 'monospace',
            fontSize: 22,
            fontWeight: FontWeight.w700,
            letterSpacing: 2,
          ),
        ),
      ],
    ),
  );
}

class _StageCard extends StatelessWidget {
  const _StageCard({
    required this.title,
    required this.description,
    required this.icon,
    required this.color,
    required this.count,
    required this.onTap,
  });

  final String title;
  final String description;
  final IconData icon;
  final Color color;
  final int count;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Card(
      color: const Color(0xFF101C2B),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(12),
        child: Stack(
          children: [
            Padding(
              padding: const EdgeInsets.all(20),
              child: Row(
                children: [
                  CircleAvatar(
                    backgroundColor: color.withValues(alpha: .16),
                    foregroundColor: color,
                    child: Icon(icon),
                  ),
                  const SizedBox(width: 16),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          title,
                          style: const TextStyle(
                            color: Colors.white,
                            fontWeight: FontWeight.w800,
                            letterSpacing: 1.2,
                          ),
                        ),
                        const SizedBox(height: 5),
                        Text(
                          description,
                          style: const TextStyle(color: Color(0xFFB7C0CC)),
                        ),
                      ],
                    ),
                  ),
                  Icon(Icons.chevron_right_rounded, color: color),
                ],
              ),
            ),
            if (count > 0)
              Positioned(
                top: 8,
                right: 8,
                child: Semantics(
                  label: '$count tarefas abertas de $title',
                  child: ExcludeSemantics(
                    child: CircleAvatar(
                      radius: 15,
                      backgroundColor: color,
                      foregroundColor: Colors.white,
                      child: Text(
                        '$count',
                        style: const TextStyle(
                          fontSize: 13,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ),
                  ),
                ),
              ),
          ],
        ),
      ),
    );
  }
}
