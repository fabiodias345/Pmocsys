import 'package:flutter/material.dart';

import '../../services/api_client.dart';

class TeamReportPage extends StatefulWidget {
  const TeamReportPage({super.key, required this.api, required this.session});

  final ApiClient api;
  final ApiSession session;

  @override
  State<TeamReportPage> createState() => _TeamReportPageState();
}

class _TeamReportPageState extends State<TeamReportPage> {
  late DateTime _from;
  late DateTime _to;
  TeamReport? _report;
  bool _loading = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    final now = DateTime.now();
    _from = DateTime(now.year, now.month);
    _to = DateTime(now.year, now.month, now.day);
    _load();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final report = await widget.api.fetchTeamReport(
        token: widget.session.token,
        from: _from,
        to: _to,
      );
      if (mounted) setState(() => _report = report);
    } on ApiException catch (error) {
      if (mounted) setState(() => _error = error.message);
    } catch (_) {
      if (mounted)
        setState(() => _error = 'Não foi possível carregar o relatório.');
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _pickDate({required bool start}) async {
    final picked = await showDatePicker(
      context: context,
      initialDate: start ? _from : _to,
      firstDate: DateTime(2018),
      lastDate: DateTime.now().add(const Duration(days: 365)),
      helpText: start ? 'Data inicial' : 'Data final',
    );
    if (picked == null || !mounted) return;
    setState(() {
      if (start) {
        _from = DateTime(picked.year, picked.month, picked.day);
        if (_from.isAfter(_to)) _to = _from;
      } else {
        _to = DateTime(picked.year, picked.month, picked.day);
        if (_to.isBefore(_from)) _from = _to;
      }
    });
    await _load();
  }

  String _date(DateTime? value) {
    if (value == null) return 'Data não informada';
    final local = value.toLocal();
    return '${local.day.toString().padLeft(2, '0')}/${local.month.toString().padLeft(2, '0')}/${local.year}';
  }

  String _periodDate(DateTime value) =>
      '${value.day.toString().padLeft(2, '0')}/${value.month.toString().padLeft(2, '0')}/${value.year}';

  String _service(String value) => switch (value) {
    'filter_cleaning' => 'Limpeza de filtros',
    'hygienization' => 'Higienização',
    'condenser_cleaning' => 'Limpeza de condensadora',
    'corrective' => 'Corretiva',
    'duct' => 'Dutos',
    'exhaust' => 'Exaustão',
    'air_curtain' => 'Cortina de ar',
    'pressure' => 'Pressão',
    'air_quality' => 'Qualidade do ar',
    'movement' => 'Movimentação',
    _ => value.isEmpty ? 'Serviço' : value,
  };

  String _status(String value) => switch (value) {
    'completed' => 'Concluído',
    'in_progress' => 'Em andamento',
    'partially_completed' => 'Parcial',
    'planned' || 'scheduled' => 'Agendado',
    'pending_weather' => 'Aguardando clima',
    _ => value,
  };

  @override
  Widget build(BuildContext context) {
    final report = _report;
    return Scaffold(
      appBar: AppBar(title: const Text('Relatório da equipe')),
      body: RefreshIndicator(
        onRefresh: _load,
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            Text(
              report?.teamName ??
                  (widget.session.team['name'] as String? ?? 'Minha equipe'),
              style: Theme.of(context).textTheme.titleLarge,
            ),
            const SizedBox(height: 12),
            Row(
              children: [
                Expanded(
                  child: _dateButton(
                    'De ${_periodDate(_from)}',
                    () => _pickDate(start: true),
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: _dateButton(
                    'Até ${_periodDate(_to)}',
                    () => _pickDate(start: false),
                  ),
                ),
              ],
            ),
            if (_loading) const LinearProgressIndicator(),
            if (_error != null)
              Card(
                child: ListTile(
                  leading: const Icon(Icons.error_outline, color: Colors.red),
                  title: Text(_error!),
                  trailing: IconButton(
                    icon: const Icon(Icons.refresh),
                    onPressed: _load,
                  ),
                ),
              ),
            if (report != null) ...[
              const SizedBox(height: 12),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  _metric('Serviços', report.total, Colors.blue),
                  _metric('Concluídos', report.completed, Colors.green),
                  _metric('Pendentes', report.pending, Colors.orange),
                  _metric(
                    'Evidência incompleta',
                    report.missingEvidence,
                    Colors.deepOrange,
                  ),
                ],
              ),
              const SizedBox(height: 14),
              Text(
                'Serviços no período',
                style: Theme.of(context).textTheme.titleMedium,
              ),
              if (report.rows.isEmpty)
                const Card(
                  child: ListTile(
                    title: Text('Nenhum serviço encontrado nesse período.'),
                  ),
                )
              else
                ...report.rows.map(
                  (row) => Card(
                    child: ListTile(
                      leading: Icon(
                        row.status == 'completed'
                            ? Icons.check_circle
                            : Icons.assignment_outlined,
                        color: row.status == 'completed'
                            ? Colors.green
                            : Colors.blueGrey,
                      ),
                      title: Text(_service(row.serviceType)),
                      subtitle: Text(
                        [
                          _date(row.performedAt),
                          if ((row.fuel ?? '').isNotEmpty) 'FUEL ${row.fuel}',
                          if ((row.qrCode ?? '').isNotEmpty) 'QR ${row.qrCode}',
                          if ((row.location ?? '').isNotEmpty) row.location!,
                          'Evidências: ${[if (row.hasChecklist) 'checklist', if (row.hasPhotos) 'foto', if (row.hasSignature) 'assinatura', if (row.hasGps) 'GPS'].join(', ').ifEmpty('incompletas')}',
                        ].join(' · '),
                      ),
                      trailing: Text(
                        _status(row.status),
                        textAlign: TextAlign.end,
                      ),
                    ),
                  ),
                ),
            ],
          ],
        ),
      ),
    );
  }

  Widget _dateButton(String text, VoidCallback onPressed) =>
      OutlinedButton.icon(
        onPressed: _loading ? null : onPressed,
        icon: const Icon(Icons.calendar_month_outlined),
        label: Text(text, maxLines: 1, overflow: TextOverflow.ellipsis),
      );

  Widget _metric(String label, int value, Color color) => SizedBox(
    width: 165,
    child: Card(
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(label, style: Theme.of(context).textTheme.bodyMedium),
            const SizedBox(height: 5),
            Text(
              '$value',
              style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                color: color,
                fontWeight: FontWeight.bold,
              ),
            ),
          ],
        ),
      ),
    ),
  );
}

extension on String {
  String ifEmpty(String fallback) => isEmpty ? fallback : this;
}
