import 'dart:async';
import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:mobile_scanner/mobile_scanner.dart';
import 'package:connectivity_plus/connectivity_plus.dart';

import '../../services/api_client.dart';
import '../../services/robot_evidence_rules.dart';
import '../../services/offline_media_store.dart';
import '../../services/offline_store.dart';
import '../../services/offline_sync_service.dart';
import '../checklist/checklist_page.dart';
import 'route_planning.dart';

/// Rótulo em português para cada tipo de serviço da agenda.
String serviceTypeLabel(String type) {
  return switch (type) {
    'filter_cleaning' => 'Limpeza de filtro',
    'hygienization' => 'Higienização',
    'condenser_cleaning' => 'Condensadora da preventiva anual',
    'corrective' => 'Corretiva',
    'duct' => 'Duto',
    'exhaust' => 'Exaustão',
    'pressure' => 'Pressão',
    'air_quality' => 'Qualidade do ar',
    'air_curtain' => 'Cortina de ar',
    'movement' => 'Movimentação',
    _ => type.isEmpty ? 'Serviço' : type,
  };
}

bool _matchesServiceFilter(RouteOrder order, String? filter) {
  if (filter == null) return true;
  if (filter == 'pressure') {
    return order.checklistType == 'pressure' || order.serviceType == 'pressure';
  }
  if (filter == 'corrective') {
    return order.serviceType == 'corrective' &&
        order.checklistType != 'pressure';
  }
  return order.serviceType == filter;
}

String _orderServiceLabel(RouteOrder order) =>
    order.checklistType == 'pressure' || order.serviceType == 'pressure'
    ? 'Aferição de pressão'
    : serviceTypeLabel(order.serviceType);

class ServiceRecord {
  const ServiceRecord({
    required this.id,
    required this.equipment,
    required this.location,
    required this.scheduledFor,
    required this.status,
  });

  final String id;
  final String equipment;
  final String location;
  final String scheduledFor;
  final ServiceStatus status;
}

enum ServiceStatus { pending, inProgress, completed }

/*
const demoServices = <ServiceRecord>[
  ServiceRecord(
    id: 'OS-2026-001',
    equipment: 'Split 24.000 BTU',
    location: 'HU · Bloco A · Sala 102',
    scheduledFor: 'Hoje · 08:00',
    status: ServiceStatus.pending,
  ),
  ServiceRecord(
    id: 'OS-2026-002',
    equipment: 'Chiller 120 TR',
    location: 'HU · Casa de máquinas',
    scheduledFor: 'Hoje · 10:30',
    status: ServiceStatus.inProgress,
  ),
  ServiceRecord(
    id: 'OS-2026-003',
    equipment: 'Fan coil 15 TR',
    location: 'HU · Bloco C · UTI',
    scheduledFor: 'Amanhã · 08:00',
    status: ServiceStatus.pending,
  ),
];

/// Formata a data local como YYYY-MM-DD (chave usada pela agenda).
*/

String todayKey() {
  final now = DateTime.now();
  final month = now.month.toString().padLeft(2, '0');
  final day = now.day.toString().padLeft(2, '0');
  return '${now.year}-$month-$day';
}

class ServicesPage extends StatefulWidget {
  const ServicesPage({
    super.key,
    required this.api,
    required this.session,
    this.serviceTypeFilter,
  });

  final ApiClient api;
  final ApiSession session;
  final String? serviceTypeFilter;

  @override
  State<ServicesPage> createState() => _ServicesPageState();
}

class _ServicesPageState extends State<ServicesPage>
    with WidgetsBindingObserver {
  bool _demo = false;
  bool _loading = true;
  bool _manualSyncInProgress = false;
  bool _requestInFlight = false;
  bool _reloadAfterCurrentRequest = false;
  String? _error;
  DayRoute? _route;
  DateTime? _routeSavedAt;
  int _queuedCount = 0;
  String? _queuedSummary;
  String? _queuedRobotUploadUrl;
  Set<int> _queuedOrderIds = {};
  Set<int> _locallyCompletedOrderIds = {};
  Map<int, String> _queuedStatusByOrder = {};
  Map<int, String> _queuedRobotLinkByOrder = {};
  Timer? _refreshTimer;
  Timer? _syncRetryTimer;
  StreamSubscription<List<ConnectivityResult>>? _connectivitySubscription;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    // Sessão de demonstração não fala com a API.
    _demo = widget.session.token == 'demo';
    _load();
    if (!_demo) {
      _connectivitySubscription = Connectivity().onConnectivityChanged.listen((
        results,
      ) {
        if (results.any((result) => result != ConnectivityResult.none)) {
          _syncPending();
        }
      });
      _syncRetryTimer = Timer.periodic(
        const Duration(seconds: 15),
        (_) => _retryPendingSync(),
      );
    }
    _refreshTimer = Timer.periodic(const Duration(seconds: 30), (_) {
      _load(showLoading: false);
      _syncPending();
    });
  }

  @override
  void dispose() {
    _refreshTimer?.cancel();
    _syncRetryTimer?.cancel();
    _connectivitySubscription?.cancel();
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) {
      _load(showLoading: false);
      _syncPending();
    }
  }

  Future<void> _syncPending() async {
    if (_demo) return;
    try {
      final store = OfflineStore.instance;
      final pendingBefore = (await store.pending(widget.session)).length;
      await OfflineSyncService(
        api: widget.api,
        session: widget.session,
      ).syncPending();
      await _refreshOutboxSummary();
      final pendingAfter = (await store.pending(widget.session)).length;
      if (pendingAfter < pendingBefore) await _load(showLoading: false);
    } catch (_) {
      // Uma falha local também não pode bloquear a visualização da rota.
    }
  }

  Future<void> _retryPendingSync() async {
    try {
      if ((await OfflineStore.instance.pending(widget.session)).isEmpty) return;
      final connectivity = await Connectivity().checkConnectivity();
      if (connectivity.any((result) => result != ConnectivityResult.none)) {
        await _syncPending();
      }
    } catch (_) {
      // A próxima tentativa periódica repete a sincronização.
    }
  }

  Future<void> _manualSync() async {
    if (_manualSyncInProgress) return;
    setState(() => _manualSyncInProgress = true);
    String message;
    try {
      await _syncPending();
      await _load(showLoading: false);
      final items = await OfflineStore.instance.outbox(widget.session);
      if (items.isEmpty) {
        message = 'Sincronização concluída; rota atualizada.';
      } else {
        final reason = items.first['reason']?.toString();
        final state = items.first['state']?.toString();
        message = reason == null || reason.isEmpty
            ? 'Ainda há serviço aguardando sincronização.'
            : state == 'rejected'
            ? 'Serviço rejeitado pela API: ${_syncReasonLabel(reason)}'
            : 'Falha na sincronização: ${_syncReasonLabel(reason)}';
      }
    } catch (error) {
      message = 'Falha ao sincronizar: $error';
    } finally {
      if (mounted) setState(() => _manualSyncInProgress = false);
    }
    if (mounted) {
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text(message)));
    }
  }

  Future<void> _discardLocalExecution(int orderId, {String? identifier}) async {
    final orderLabel = identifier ?? 'O.S. #$orderId';
    final discard = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: const Text('Excluir pendência deste aparelho?'),
        content: Text(
          '$orderLabel: serão apagados do aparelho os dados e anexos ainda não sincronizados. A O.S. na web não será alterada.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialogContext, false),
            child: const Text('Cancelar'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(dialogContext, true),
            child: const Text('Excluir pendência'),
          ),
        ],
      ),
    );
    if (discard != true || !mounted) return;

    final store = OfflineStore.instance;
    final items = await store.outbox(widget.session);
    final mediaStore = OfflineMediaStore();
    for (final item in items.where(
      (item) => int.tryParse(item['order_id'].toString()) == orderId,
    )) {
      final executionId = item['execution_id']! as String;
      await store.removeSynced(widget.session, executionId);
      await mediaStore.deleteExecution(executionId);
    }
    await _refreshOutboxSummary();
  }

  Future<void> _refreshOutboxSummary() async {
    final store = OfflineStore.instance;
    final count = await store.pendingCount(widget.session);
    final items = await store.outbox(widget.session);
    final statuses = <int, String>{};
    final robotLinks = <int, String>{};
    final locallyCompleted = <int>{};
    final queuedOrderIds = <int>{};
    String? summary;
    String? summaryRobotLink;
    for (final item in items) {
      final orderId = int.tryParse(item['order_id'].toString());
      if (orderId != null) {
        queuedOrderIds.add(orderId);
        locallyCompleted.add(orderId);
        final payload =
            jsonDecode(item['payload']! as String) as Map<String, dynamic>;
        final uploadUrl = payload['robotEvidenceUploadUrl']?.toString();
        final reason = item['reason']?.toString();
        if (summary == null) {
          summary = reason == 'robot_evidence_files_required'
              ? payload['robotEvidenceEmailStatus'] == 'sent'
                    ? 'Link enviado à empresa; aguardando os arquivos do robô.'
                    : 'Aguardando arquivos do robô; o envio do link à empresa está pendente.'
              : item['state'] == 'rejected'
              ? 'Rejeitado pela API: ${_syncReasonLabel(reason)}'
              : reason == null || reason.isEmpty
              ? 'Aguardando sincronização.'
              : 'Falha na última tentativa: ${_syncReasonLabel(reason)}';
          if (uploadUrl != null && uploadUrl.isNotEmpty) {
            summaryRobotLink = uploadUrl;
          }
        }
        final robotWasUsed =
            payload['serviceType'] == 'duct' &&
            robotWasUsedInAnswers(
              (payload['checklistAnswers'] as List? ?? const [])
                  .whereType<Map>(),
            );
        if (uploadUrl != null && uploadUrl.isNotEmpty) {
          robotLinks[orderId] = uploadUrl;
        }
        statuses[orderId] = uploadUrl != null && uploadUrl.isNotEmpty
            ? reason == 'robot_evidence_files_required'
                  ? payload['robotEvidenceEmailStatus'] == 'sent'
                        ? 'Aguardando a empresa enviar os arquivos do robô.'
                        : 'Arquivos do robô pendentes; envio do link à empresa pendente.'
                  : payload['robotEvidenceEmailStatus'] == 'sent'
                  ? 'Link enviado ao e-mail da empresa.'
                  : 'Link criado; envio por e-mail pendente.'
            : item['state'] == 'rejected'
            ? 'Rejeitado: ${item['reason'] ?? 'corrigir dados'}'
            : robotWasUsed
            ? 'Link do robô será criado e enviado quando houver internet.'
            : item['reason'] == null
            ? 'Na fila para sincronizar'
            : 'Aguardando sincronização: ${item['reason']}';
      }
    }
    if (mounted) {
      setState(() {
        _queuedCount = count;
        _queuedSummary = summary;
        _queuedRobotUploadUrl = summaryRobotLink;
        _queuedOrderIds = queuedOrderIds;
        _locallyCompletedOrderIds = locallyCompleted;
        _queuedStatusByOrder = statuses;
        _queuedRobotLinkByOrder = robotLinks;
      });
    }
  }

  Future<void> _load({bool showLoading = true}) async {
    if (_demo) {
      setState(() {
        _loading = false;
        _error = null;
      });
      return;
    }
    if (_requestInFlight) {
      _reloadAfterCurrentRequest = true;
      return;
    }
    _requestInFlight = true;
    final offline = OfflineStore.instance;
    if (showLoading) {
      setState(() {
        _loading = _route == null;
        _error = null;
      });
    }
    try {
      try {
        final cacheKey = widget.serviceTypeFilter == null
            ? todayKey()
            : 'open_tasks:${widget.serviceTypeFilter}';
        final cached = await offline.loadRoute(widget.session, cacheKey);
        await _refreshOutboxSummary();
        if (mounted && cached != null && _route == null) {
          setState(() {
            _route = cached.route;
            _routeSavedAt = cached.savedAt;
            _loading = false;
            _error = null;
          });
        }
      } catch (_) {
        // Ainda tenta a API se o armazenamento local estiver indisponível.
      }
      final route = widget.serviceTypeFilter == null
          ? await widget.api.fetchRoute(
              date: todayKey(),
              token: widget.session.token,
            )
          : await widget.api.fetchOpenTasks(
              token: widget.session.token,
              serviceType: widget.serviceTypeFilter,
            );
      await offline.saveRoute(
        widget.session,
        route,
        cacheKey: widget.serviceTypeFilter == null
            ? null
            : 'open_tasks:${widget.serviceTypeFilter}',
      );
      if (!mounted) return;
      setState(() {
        _route = route;
        _routeSavedAt = DateTime.now();
        _error = null;
        _loading = false;
      });
    } catch (error) {
      if (!mounted) return;
      if (_route == null) {
        setState(() {
          _error = error.toString();
          _loading = false;
        });
      }
    } finally {
      _requestInFlight = false;
      if (_reloadAfterCurrentRequest && mounted) {
        _reloadAfterCurrentRequest = false;
        unawaited(_load(showLoading: false));
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_loading) {
      return Scaffold(
        appBar: AppBar(title: const Text('Serviços')),
        body: const Center(child: CircularProgressIndicator()),
      );
    }
    if (_error != null) {
      return Scaffold(
        appBar: AppBar(title: const Text('Serviços')),
        body: Center(
          child: Padding(
            padding: const EdgeInsets.all(24),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                const Icon(Icons.cloud_off_outlined, size: 48),
                const SizedBox(height: 12),
                Text(_error!, textAlign: TextAlign.center),
                const SizedBox(height: 16),
                FilledButton.icon(
                  onPressed: _load,
                  icon: const Icon(Icons.refresh),
                  label: const Text('Tentar novamente'),
                ),
              ],
            ),
          ),
        ),
      );
    }
    return Scaffold(
      appBar: AppBar(
        title: const Text('Serviços'),
        actions: [
          IconButton(
            onPressed: _manualSyncInProgress ? null : _manualSync,
            icon: _manualSyncInProgress
                ? const SizedBox.square(
                    dimension: 20,
                    child: CircularProgressIndicator(strokeWidth: 2),
                  )
                : const Icon(Icons.sync_rounded),
            tooltip: 'Sincronizar agora',
          ),
        ],
      ),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(20, 8, 20, 24),
        children: [
          if (_queuedCount > 0)
            Card(
              child: ListTile(
                leading: Icon(
                  _queuedCount > 0 ? Icons.sync : Icons.cloud_done_outlined,
                ),
                title: Text(
                  _queuedCount > 0
                      ? '$_queuedCount serviço(s) salvo(s) neste aparelho'
                      : 'Rota salva neste aparelho',
                ),
                subtitle: _queuedCount > 0
                    ? Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Text(_queuedSummary ?? 'Aguardando sincronização.'),
                          if (_queuedOrderIds.length == 1)
                            TextButton.icon(
                              onPressed: () => _discardLocalExecution(
                                _queuedOrderIds.single,
                              ),
                              icon: const Icon(Icons.delete_outline),
                              label: const Text('Excluir esta pendência'),
                            ),
                        ],
                      )
                    : _routeSavedAt == null
                    ? null
                    : Text('Atualizada em ${_routeSavedAt!.toLocal()}'),
                trailing: _queuedRobotUploadUrl == null
                    ? null
                    : IconButton(
                        tooltip: 'Copiar link para a empresa',
                        onPressed: () => Clipboard.setData(
                          ClipboardData(text: _queuedRobotUploadUrl!),
                        ),
                        icon: const Icon(Icons.copy_outlined),
                      ),
              ),
            ),
          if (_demo) ...[const _DemoNotice(), const SizedBox(height: 20)],
          if (_hasScannableOrder) ...[
            FilledButton.icon(
              onPressed: _demo ? null : () => _scanAndOpenChecklist(context),
              icon: const Icon(Icons.qr_code_scanner),
              label: const Text('Ler QR / FUEL da máquina'),
            ),
            const SizedBox(height: 16),
          ],
          Text(
            widget.serviceTypeFilter == 'filter_cleaning'
                ? 'Limpezas de filtros'
                : widget.serviceTypeFilter != null
                ? 'Tarefas abertas — ${serviceTypeLabel(widget.serviceTypeFilter!)}'
                : (_demo ? 'Ordens programadas' : 'Rota de hoje'),
            style: Theme.of(
              context,
            ).textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w800),
          ),
          const SizedBox(height: 12),
          ..._realOrders(context),
        ],
      ),
    );
  }

  List<Widget> _realOrders(BuildContext context) {
    final filteredOrders = (_route?.orders ?? const <RouteOrder>[])
        .where(
          (order) =>
              widget.serviceTypeFilter == null ||
              _matchesServiceFilter(order, widget.serviceTypeFilter),
        )
        .toList();
    final orders =
        widget.serviceTypeFilter == null
              ? sortRouteOrders(filteredOrders)
              : filteredOrders
          ..sort(
            (a, b) => (a.scheduledFor ?? '').compareTo(b.scheduledFor ?? ''),
          );
    if (orders.isEmpty) {
      return [
        Card(
          child: Padding(
            padding: EdgeInsets.all(20),
            child: Column(
              children: [
                Icon(Icons.event_available_outlined, size: 40),
                SizedBox(height: 10),
                Text(
                  widget.serviceTypeFilter == null
                      ? 'Nenhum serviço programado para hoje.'
                      : 'Nenhuma tarefa aberta deste tipo.',
                  textAlign: TextAlign.center,
                ),
              ],
            ),
          ),
        ),
      ];
    }
    final result = <Widget>[];
    String? previousGroup;
    for (final order in orders) {
      final date = order.scheduledFor ?? '';
      final parsedDate = DateTime.tryParse(date);
      final group = widget.serviceTypeFilter == null
          ? routeGroupLabel(order)
          : parsedDate == null
          ? 'Data não informada'
          : '${parsedDate.day.toString().padLeft(2, '0')}/${parsedDate.month.toString().padLeft(2, '0')}/${parsedDate.year}';
      if (group != previousGroup) {
        result.add(
          Padding(
            padding: const EdgeInsets.only(top: 8, bottom: 8),
            child: Text(
              group,
              style: Theme.of(
                context,
              ).textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w800),
            ),
          ),
        );
        previousGroup = group;
      }
      result.add(
        Padding(
          padding: const EdgeInsets.only(bottom: 12),
          child: _RealOrderCard(
            order: order,
            queuedStatus: _queuedStatusByOrder[order.id],
            queuedRobotLink: _queuedRobotLinkByOrder[order.id],
            onDiscardQueued: _locallyCompletedOrderIds.contains(order.id)
                ? () => _discardLocalExecution(
                    order.id,
                    identifier: routeEquipmentIdentifiers(order).join(' · '),
                  )
                : null,
            onTap: _locallyCompletedOrderIds.contains(order.id)
                ? null
                : () async {
                    await Navigator.of(context).push(
                      MaterialPageRoute<void>(
                        builder: (_) => RealServiceDetailPage(
                          api: widget.api,
                          session: widget.session,
                          order: order,
                          executionTeamSnapshot: _route?.executionTeamSnapshot,
                          checklist: _route?.checklistFor(
                            order.checklistType ?? order.serviceType,
                          ),
                        ),
                      ),
                    );
                    if (mounted) _load();
                  },
          ),
        ),
      );
    }
    return result;
  }

  bool get _hasScannableOrder => (_route?.orders ?? const <RouteOrder>[]).any(
    (order) =>
        _matchesServiceFilter(order, widget.serviceTypeFilter) &&
        !_locallyCompletedOrderIds.contains(order.id),
  );

  Future<void> _scanAndOpenChecklist(BuildContext context) async {
    final scannedQr = await Navigator.of(context).push<String>(
      MaterialPageRoute<String>(builder: (_) => const QrScannerPage()),
    );
    if (!context.mounted || scannedQr == null) return;
    final order = findRouteOrderByQr(
      (_route?.orders ?? const <RouteOrder>[])
          .where(
            (item) =>
                _matchesServiceFilter(item, widget.serviceTypeFilter) &&
                !_locallyCompletedOrderIds.contains(item.id),
          )
          .toList(),
      scannedQr,
    );
    if (order == null) {
      await showDialog<void>(
        context: context,
        builder: (dialogContext) => AlertDialog(
          title: const Text('Máquina fora da rota'),
          content: const Text('Esta máquina não está na lista de hoje.'),
          actions: [
            FilledButton(
              onPressed: () => Navigator.pop(dialogContext),
              child: const Text('Entendi'),
            ),
          ],
        ),
      );
      return;
    }
    await Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => ChecklistPage(
          service: _toDemoRecord(order),
          checklist: _route?.checklistFor(
            order.checklistType ?? order.serviceType,
          ),
          submission: ChecklistSubmission(
            api: widget.api,
            session: widget.session,
            orderId: order.id,
            equipmentId: order.equipmentId,
            serviceType: order.serviceType,
            preventiveFinal: order.preventiveFinal ?? true,
            executionTeamSnapshot: _route?.executionTeamSnapshot,
          ),
          onComplete: () {},
        ),
      ),
    );
    if (context.mounted) _load(showLoading: false);
  }
}

class ServiceDetailPage extends StatelessWidget {
  const ServiceDetailPage({super.key, required this.service});

  final ServiceRecord service;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(service.id)),
      body: ListView(
        padding: const EdgeInsets.all(20),
        children: [
          _ServiceHeader(service: service),
          const SizedBox(height: 20),
          Text(
            'Equipamento',
            style: Theme.of(
              context,
            ).textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w800),
          ),
          const SizedBox(height: 10),
          Card(
            child: ListTile(
              leading: const CircleAvatar(child: Icon(Icons.ac_unit_outlined)),
              title: Text(service.equipment),
              subtitle: Text('${service.location}\nPatrimônio: demonstração'),
              isThreeLine: true,
            ),
          ),
          const SizedBox(height: 24),
          FilledButton.icon(
            onPressed: () => Navigator.of(context).push(
              MaterialPageRoute<void>(
                builder: (_) =>
                    ChecklistPage(service: service, onComplete: () {}),
              ),
            ),
            icon: const Icon(Icons.fact_check_outlined),
            label: const Text('Iniciar checklist'),
          ),
        ],
      ),
    );
  }
}

/// Detalhe de uma ordem real da rota, com checklist do dicionário.
class RealServiceDetailPage extends StatelessWidget {
  const RealServiceDetailPage({
    super.key,
    required this.api,
    required this.session,
    required this.order,
    required this.checklist,
    required this.executionTeamSnapshot,
  });

  final ApiClient api;
  final ApiSession session;
  final RouteOrder order;
  final RouteChecklist? checklist;
  final Map<String, dynamic>? executionTeamSnapshot;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(order.fuel ?? 'Ordem #${order.id}')),
      body: ListView(
        padding: const EdgeInsets.all(20),
        children: [
          Card(
            child: Padding(
              padding: const EdgeInsets.all(18),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  _StatusBadge(label: _orderStatusLabel(order.status)),
                  const SizedBox(height: 14),
                  Text(
                    serviceTypeLabel(order.serviceType),
                    style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                  const SizedBox(height: 6),
                  Text(order.location ?? 'Local não informado'),
                  if (order.serviceDescription?.trim().isNotEmpty == true) ...[
                    const SizedBox(height: 12),
                    Text(
                      'Descrição do serviço',
                      style: Theme.of(context).textTheme.titleMedium?.copyWith(
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                    const SizedBox(height: 4),
                    Text(order.serviceDescription!.trim()),
                  ],
                  const SizedBox(height: 12),
                  Row(
                    children: [
                      const Icon(Icons.place_outlined, size: 18),
                      const SizedBox(width: 6),
                      Expanded(child: Text('Setor: ${order.sector ?? '-'}')),
                    ],
                  ),
                  const SizedBox(height: 4),
                  Row(
                    children: [
                      const Icon(Icons.speed_outlined, size: 18),
                      const SizedBox(width: 6),
                      Text('Criticidade: ${order.criticality ?? '-'}'),
                    ],
                  ),
                ],
              ),
            ),
          ),
          const SizedBox(height: 24),
          Text(
            'Evidências obrigatórias',
            style: Theme.of(
              context,
            ).textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w800),
          ),
          const SizedBox(height: 8),
          Text(
            order.serviceType == 'movement' && order.equipmentId == null
                ? 'Para concluir a instalação, preencha o checklist e registre uma foto do local de destino.'
                : 'Para concluir o serviço é necessário preencher o checklist e registrar a foto do equipamento.',
          ),
          const SizedBox(height: 24),
          FilledButton.icon(
            onPressed: () => _confirmQrAndOpenChecklist(context),
            icon: const Icon(Icons.fact_check_outlined),
            label: const Text('Executar checklist'),
          ),
        ],
      ),
    );
  }

  Future<void> _confirmQrAndOpenChecklist(BuildContext context) async {
    final isDuctService = order.serviceType == 'duct';
    final isUnregisteredInstallation =
        order.serviceType == 'movement' && order.equipmentId == null;
    if (!isDuctService &&
        !isUnregisteredInstallation &&
        !(order.qrCode?.trim().isNotEmpty ?? false) &&
        !(order.fuel?.trim().isNotEmpty ?? false)) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Esta máquina não possui QR Code nem FUEL cadastrado.'),
        ),
      );
      return;
    }
    if (!isDuctService && !isUnregisteredInstallation) {
      final scannedQr = await Navigator.of(context).push<String>(
        MaterialPageRoute<String>(builder: (_) => const QrScannerPage()),
      );
      if (!context.mounted || scannedQr == null) return;
      if (!orderMatchesQrOrFuel(order, scannedQr)) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text(
              'O código lido não confere com o QR ou FUEL da máquina.',
            ),
          ),
        );
        return;
      }
    }
    await Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => ChecklistPage(
          service: _toDemoRecord(order),
          checklist: checklist,
          submission: ChecklistSubmission(
            api: api,
            session: session,
            orderId: order.id,
            equipmentId: order.equipmentId,
            serviceType: order.serviceType,
            preventiveFinal: order.preventiveFinal ?? true,
            executionTeamSnapshot: executionTeamSnapshot,
          ),
          // Ao concluir pelo detalhe, remova também o detalhe da pilha para
          // voltar à lista já filtrada (filtros, corretivas ou outro serviço).
          onComplete: () => Navigator.of(context).pop(),
        ),
      ),
    );
  }
}

class QrScannerPage extends StatefulWidget {
  const QrScannerPage({super.key});

  @override
  State<QrScannerPage> createState() => _QrScannerPageState();
}

class _QrScannerPageState extends State<QrScannerPage> {
  final MobileScannerController _controller = MobileScannerController();
  bool _handled = false;

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  Future<void> _typeCode() async {
    await _controller.stop();
    if (!mounted) return;
    final code = await showDialog<String>(
      context: context,
      builder: (_) => const _ManualCodeDialog(),
    );
    if (mounted && code?.trim().isNotEmpty == true) {
      Navigator.pop(context, code!.trim());
      return;
    }
    if (mounted) {
      await _controller.start();
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Ler QR / código de barras')),
    body: Stack(
      fit: StackFit.expand,
      children: [
        MobileScanner(
          controller: _controller,
          onDetect: (capture) {
            final code = capture.barcodes
                .map((barcode) => barcode.rawValue)
                .whereType<String>()
                .firstWhere(
                  (value) => value.trim().isNotEmpty,
                  orElse: () => '',
                );
            if (code.isNotEmpty && !_handled) {
              _handled = true;
              Navigator.pop(context, code.trim());
            }
          },
        ),
        Center(
          child: Container(
            width: 250,
            height: 250,
            decoration: BoxDecoration(
              border: Border.all(color: Colors.white, width: 3),
              borderRadius: BorderRadius.circular(18),
            ),
          ),
        ),
        Positioned(
          left: 24,
          right: 24,
          bottom: 24,
          child: FilledButton.icon(
            onPressed: _typeCode,
            icon: const Icon(Icons.keyboard_alt_outlined),
            label: const Text('Digitar código manualmente'),
          ),
        ),
      ],
    ),
  );
}

class _ManualCodeDialog extends StatefulWidget {
  const _ManualCodeDialog();

  @override
  State<_ManualCodeDialog> createState() => _ManualCodeDialogState();
}

class _ManualCodeDialogState extends State<_ManualCodeDialog> {
  final _input = TextEditingController();

  @override
  void dispose() {
    _input.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AlertDialog(
    title: const Text('Digitar QR / FUEL'),
    content: TextField(
      controller: _input,
      autofocus: true,
      textInputAction: TextInputAction.done,
      decoration: const InputDecoration(hintText: 'Ex.: AC-0102'),
      onSubmitted: (_) => Navigator.pop(context, _input.text),
    ),
    actions: [
      TextButton(
        onPressed: () => Navigator.pop(context),
        child: const Text('Cancelar'),
      ),
      FilledButton(
        onPressed: () => Navigator.pop(context, _input.text),
        child: const Text('Confirmar'),
      ),
    ],
  );
}

ServiceRecord _toDemoRecord(RouteOrder order) => ServiceRecord(
  id: order.fuel ?? 'Ordem #${order.id}',
  equipment: serviceTypeLabel(order.serviceType),
  location: order.location ?? '',
  scheduledFor: order.scheduledFor ?? '',
  status: ServiceStatus.pending,
);

String _orderStatusLabel(String status) {
  return switch (status) {
    'planned' => 'Em triagem',
    'scheduled' => 'Programada',
    'in_progress' => 'Em execução',
    'completed' => 'Concluída',
    'cancelled' => 'Cancelada',
    'pending_weather' => 'Condensadora pendente por clima',
    'pending_capacity' => 'Pendente por capacidade',
    'partially_completed' => 'Preventiva parcial',
    _ => status,
  };
}

String _syncReasonLabel(String? reason) => switch (reason) {
  'checklist_required' => 'checklist incompleto',
  'photos_required' => 'faltam fotos obrigatórias',
  'signature_required' => 'falta assinatura ou justificativa do responsável',
  'order_not_found_or_not_yours' =>
    'ordem não encontrada para a equipe deste técnico',
  'robot_evidence_files_required' =>
    'aguardando a empresa enviar os arquivos do robô pelo link',
  null || '' => 'motivo não informado',
  _ => reason ?? 'motivo não informado',
};

class _DemoNotice extends StatelessWidget {
  const _DemoNotice();

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    return Card(
      color: colors.secondaryContainer,
      child: const Padding(
        padding: EdgeInsets.all(14),
        child: Row(
          children: [
            Icon(Icons.info_outline),
            SizedBox(width: 10),
            Expanded(
              child: Text(
                'Dados de demonstração. A integração operacional será feita em uma próxima fase.',
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/* class _ServiceCard extends StatelessWidget {
  const _ServiceCard({required this.service, required this.onTap});

  final ServiceRecord service;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    return Card(
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Expanded(
                    child: Text(
                      service.id,
                      style: const TextStyle(fontWeight: FontWeight.w800),
                    ),
                  ),
                  _StatusBadge(label: _demoStatusLabel(service.status)),
                ],
              ),
              const SizedBox(height: 12),
              Text(
                service.equipment,
                style: Theme.of(
                  context,
                ).textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w700),
              ),
              const SizedBox(height: 4),
              Text(service.location),
              const SizedBox(height: 12),
              Row(
                children: [
                  Icon(
                    Icons.schedule_outlined,
                    size: 18,
                    color: colors.onSurfaceVariant,
                  ),
                  const SizedBox(width: 6),
                  Text(service.scheduledFor),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }
}

} */

class _RealOrderCard extends StatelessWidget {
  const _RealOrderCard({
    required this.order,
    required this.onTap,
    this.queuedStatus,
    this.queuedRobotLink,
    this.onDiscardQueued,
  });

  final RouteOrder order;
  final VoidCallback? onTap;
  final String? queuedStatus;
  final String? queuedRobotLink;
  final VoidCallback? onDiscardQueued;

  @override
  Widget build(BuildContext context) {
    return Card(
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        for (final identifier in routeEquipmentIdentifiers(
                          order,
                        ))
                          Text(
                            identifier,
                            style: const TextStyle(fontWeight: FontWeight.w800),
                          ),
                      ],
                    ),
                  ),
                  Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      _StatusBadge(label: _orderStatusLabel(order.status)),
                      if (onDiscardQueued != null)
                        IconButton(
                          tooltip: 'Excluir pendência deste aparelho',
                          onPressed: onDiscardQueued,
                          icon: const Icon(Icons.delete_outline),
                        ),
                    ],
                  ),
                ],
              ),
              const SizedBox(height: 12),
              Text(
                _orderServiceLabel(order),
                style: Theme.of(
                  context,
                ).textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w700),
              ),
              if (order.preventiveStage != null) ...[
                const SizedBox(height: 4),
                Text(
                  'Etapa: ${order.preventiveStage == 'evaporator' ? 'Evaporadora' : 'Condensadora'}',
                ),
              ],
              if (order.weatherReason != null) ...[
                const SizedBox(height: 4),
                Text(
                  order.weatherReason!,
                  style: const TextStyle(fontWeight: FontWeight.w700),
                ),
              ],
              const SizedBox(height: 4),
              Text(order.location ?? 'Local não informado'),
              if (queuedStatus != null) ...[
                const SizedBox(height: 6),
                Text(
                  queuedStatus!,
                  style: const TextStyle(fontWeight: FontWeight.w700),
                ),
              ],
              if (queuedRobotLink != null)
                Row(
                  children: [
                    Expanded(
                      child: SelectableText(
                        queuedRobotLink!,
                        style: const TextStyle(fontSize: 12),
                      ),
                    ),
                    IconButton(
                      tooltip: 'Copiar link do robô',
                      onPressed: () => Clipboard.setData(
                        ClipboardData(text: queuedRobotLink!),
                      ),
                      icon: const Icon(Icons.copy_outlined),
                    ),
                  ],
                ),
              const SizedBox(height: 12),
              Row(
                children: [
                  const Icon(Icons.place_outlined, size: 18),
                  const SizedBox(width: 6),
                  Expanded(child: Text('Setor: ${order.sector ?? '-'}')),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _ServiceHeader extends StatelessWidget {
  const _ServiceHeader({required this.service});

  final ServiceRecord service;

  @override
  Widget build(BuildContext context) {
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(18),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            _StatusBadge(label: _demoStatusLabel(service.status)),
            const SizedBox(height: 14),
            Text(
              service.equipment,
              style: Theme.of(
                context,
              ).textTheme.headlineSmall?.copyWith(fontWeight: FontWeight.w800),
            ),
            const SizedBox(height: 6),
            Text(service.location),
            const SizedBox(height: 12),
            Text(
              service.scheduledFor,
              style: Theme.of(context).textTheme.labelLarge,
            ),
          ],
        ),
      ),
    );
  }
}

String _demoStatusLabel(ServiceStatus status) {
  return switch (status) {
    ServiceStatus.pending => 'Pendente',
    ServiceStatus.inProgress => 'Em execução',
    ServiceStatus.completed => 'Concluído',
  };
}

class _StatusBadge extends StatelessWidget {
  const _StatusBadge({required this.label});

  final String label;

  @override
  Widget build(BuildContext context) {
    final effective = Theme.of(context).colorScheme.primary;
    return DecoratedBox(
      decoration: BoxDecoration(
        color: effective.withValues(alpha: 0.12),
        borderRadius: BorderRadius.circular(999),
      ),
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
        child: Text(
          label,
          style: TextStyle(
            color: effective,
            fontSize: 12,
            fontWeight: FontWeight.w700,
          ),
        ),
      ),
    );
  }
}
