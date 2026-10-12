import 'package:flutter/material.dart';

import '../../services/api_client.dart';

class TaskNoticePage extends StatefulWidget {
  const TaskNoticePage({super.key, required this.api, required this.session, required this.batchId,
    required this.onSessionExpired});

  final ApiClient api;
  final ApiSession session;
  final int batchId;
  final VoidCallback onSessionExpired;

  @override
  State<TaskNoticePage> createState() => _TaskNoticePageState();
}

class _TaskNoticePageState extends State<TaskNoticePage> {
  late Future<List<Map<String, dynamic>>> _tasks;

  @override
  void initState() {
    super.initState();
    _load();
  }

  void _load() {
    _tasks = _fetch();
  }

  Future<List<Map<String, dynamic>>> _fetch() async {
    try {
      return await widget.api.fetchTaskNotification(token: widget.session.token, batchId: widget.batchId);
    } on ApiException catch (error) {
      if (error.message.startsWith('Sessão expirada')) widget.onSessionExpired();
      rethrow;
    }
  }

  String _service(String value) => switch (value) {
    'filter_cleaning' => 'Limpeza de filtro',
    'hygienization' => 'Higienização',
    'corrective' => 'Corretiva',
    'duct' => 'Dutos',
    'exhaust' => 'Exaustão',
    'pressure' => 'Pressão',
    'air_quality' => 'Qualidade do ar',
    _ => value,
  };

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Tarefas do aviso')),
    body: FutureBuilder<List<Map<String, dynamic>>>(
      future: _tasks,
      builder: (context, snapshot) {
        if (snapshot.connectionState != ConnectionState.done) {
          return const Center(child: CircularProgressIndicator());
        }
        if (snapshot.hasError) {
          return Center(child: Column(mainAxisSize: MainAxisSize.min, children: [
            const Text('Não foi possível carregar as tarefas.'),
            TextButton(onPressed: () => setState(_load), child: const Text('Tentar novamente')),
          ]));
        }
        final tasks = snapshot.data ?? const <Map<String, dynamic>>[];
        if (tasks.isEmpty) return const Center(child: Text('Estas tarefas não estão mais atribuídas à sua equipe.'));
        String? lastDate;
        final items = <Widget>[];
        for (final task in tasks) {
          final date = task['date']?.toString() ?? 'Sem data';
          if (date != lastDate) {
            items.add(Padding(
              padding: const EdgeInsets.fromLTRB(16, 20, 16, 8),
              child: Text(date, style: Theme.of(context).textTheme.titleMedium),
            ));
            lastDate = date;
          }
          final title = task['title']?.toString() ?? 'Tarefa';
          final service = _service(task['service']?.toString() ?? '');
          final location = task['location']?.toString() ?? '';
          final sector = task['sector']?.toString() ?? '';
          items.add(Card(
            margin: const EdgeInsets.symmetric(horizontal: 16, vertical: 4),
            child: ListTile(
              title: Text('$service · $title'),
              subtitle: Text([sector, location].where((value) => value.isNotEmpty).join(' · ')),
            ),
          ));
        }
        return RefreshIndicator(
          onRefresh: () async { setState(_load); await _tasks; },
          child: ListView(children: [...items, const SizedBox(height: 20)]),
        );
      },
    ),
  );
}
