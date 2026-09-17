import 'dart:async';

import 'package:flutter/material.dart';
import 'package:mobile_scanner/mobile_scanner.dart';

import '../../services/api_client.dart';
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
    'movement' => 'Movimentação',
    _ => type.isEmpty ? 'Serviço' : type,
  };
}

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
  bool _requestInFlight = false;
  String? _error;
  DayRoute? _route;
  Timer? _refreshTimer;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    // Sessão de demonstração não fala com a API.
    _demo = widget.session.token == 'demo';
    _load();
    _refreshTimer = Timer.periodic(
      const Duration(seconds: 30),
      (_) => _load(showLoading: false),
    );
  }

  @override
  void dispose() {
    _refreshTimer?.cancel();
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) {
      _load(showLoading: false);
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
    if (_requestInFlight) return;
    _requestInFlight = true;
    if (showLoading) {
      setState(() {
        _loading = true;
        _error = null;
      });
    }
    try {
      final route = await widget.api.fetchRoute(
        date: todayKey(),
        token: widget.session.token,
      );
      if (!mounted) return;
      setState(() {
        _route = route;
        _error = null;
        _loading = false;
      });
    } catch (error) {
      if (!mounted) return;
      if (showLoading || _route == null) {
        setState(() {
          _error = error.toString();
          _loading = false;
        });
      }
    } finally {
      _requestInFlight = false;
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
            onPressed: () => _load(showLoading: false),
            icon: const Icon(Icons.refresh_rounded),
            tooltip: 'Atualizar rota',
          ),
        ],
      ),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(20, 8, 20, 24),
        children: [
          if (_demo) ...[const _DemoNotice(), const SizedBox(height: 20)],
          FilledButton.icon(
            onPressed: _demo ? null : () => _scanAndOpenChecklist(context),
            icon: const Icon(Icons.qr_code_scanner),
            label: const Text('Ler QR Code da máquina'),
          ),
          const SizedBox(height: 16),
          Text(
            widget.serviceTypeFilter == 'filter_cleaning'
                ? 'Limpezas de filtros — hoje'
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
    final orders = sortRouteOrders(
      (_route?.orders ?? const <RouteOrder>[])
          .where(
            (order) =>
                widget.serviceTypeFilter == null ||
                (widget.serviceTypeFilter == 'preventive' &&
                    (order.serviceType == 'hygienization' ||
                        order.serviceType == 'condenser_cleaning')) ||
                order.serviceType == widget.serviceTypeFilter,
          )
          .toList(),
    );
    if (orders.isEmpty) {
      return [
        Card(
          child: const Padding(
            padding: EdgeInsets.all(20),
            child: Column(
              children: [
                Icon(Icons.event_available_outlined, size: 40),
                SizedBox(height: 10),
                Text(
                  'Nenhum serviço programado para hoje.',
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
      final group = routeGroupLabel(order);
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
            onTap: () async {
              await Navigator.of(context).push(
                MaterialPageRoute<void>(
                  builder: (_) => RealServiceDetailPage(
                    api: widget.api,
                    session: widget.session,
                    order: order,
                    checklist: _route?.checklistFor(order.serviceType),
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

  Future<void> _scanAndOpenChecklist(BuildContext context) async {
    final scannedQr = await Navigator.of(context).push<String>(
      MaterialPageRoute<String>(builder: (_) => const _QrScannerPage()),
    );
    if (!context.mounted || scannedQr == null) return;
    final order = findRouteOrderByQr(
      _route?.orders ?? const <RouteOrder>[],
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
          checklist: _route?.checklistFor(order.serviceType),
          submission: ChecklistSubmission(
            api: widget.api,
            session: widget.session,
            orderId: order.id,
            equipmentId: order.equipmentId,
            serviceType: order.serviceType,
            preventiveFinal: order.serviceType == 'condenser_cleaning',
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
  });

  final ApiClient api;
  final ApiSession session;
  final RouteOrder order;
  final RouteChecklist? checklist;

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
                  const SizedBox(height: 12),
                  Row(
                    children: [
                      const Icon(Icons.place_outlined, size: 18),
                      const SizedBox(width: 6),
                      Text('Setor: ${order.sector ?? '-'}'),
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
          const Text(
            'Para concluir o serviço é necessário preencher o checklist e registrar a foto do equipamento.',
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
    final expectedQr = order.qrCode?.trim() ?? '';
    if (expectedQr.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Esta máquina não possui QR Code cadastrado.'),
        ),
      );
      return;
    }
    final scannedQr = await Navigator.of(context).push<String>(
      MaterialPageRoute<String>(builder: (_) => const _QrScannerPage()),
    );
    if (!context.mounted || scannedQr == null) return;
    if (scannedQr.trim().toLowerCase() != expectedQr.toLowerCase()) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('QR Code não confere com a máquina da rota.'),
        ),
      );
      return;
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
            preventiveFinal: order.serviceType == 'condenser_cleaning',
          ),
          // Ao concluir pelo detalhe, remova também o detalhe da pilha para
          // voltar à lista já filtrada (filtros, corretivas ou outro serviço).
          onComplete: () => Navigator.of(context).pop(),
        ),
      ),
    );
  }
}

class _QrScannerPage extends StatefulWidget {
  const _QrScannerPage();

  @override
  State<_QrScannerPage> createState() => _QrScannerPageState();
}

class _QrScannerPageState extends State<_QrScannerPage> {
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
    appBar: AppBar(title: const Text('Ler QR Code')),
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
    title: const Text('Digitar QR Code'),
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
    'partially_completed' => 'Preventiva parcial',
    _ => status,
  };
}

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
  const _RealOrderCard({required this.order, required this.onTap});

  final RouteOrder order;
  final VoidCallback onTap;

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
                  _StatusBadge(label: _orderStatusLabel(order.status)),
                ],
              ),
              const SizedBox(height: 12),
              Text(
                serviceTypeLabel(order.serviceType),
                style: Theme.of(
                  context,
                ).textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w700),
              ),
              if (order.preventiveStage != null) ...[
                const SizedBox(height: 4),
                Text('Etapa: ${order.preventiveStage == 'evaporator' ? 'Evaporadora' : 'Condensadora'}'),
              ],
              if (order.weatherReason != null) ...[
                const SizedBox(height: 4),
                Text(order.weatherReason!, style: const TextStyle(fontWeight: FontWeight.w700)),
              ],
              const SizedBox(height: 4),
              Text(order.location ?? 'Local não informado'),
              const SizedBox(height: 12),
              Row(
                children: [
                  const Icon(Icons.place_outlined, size: 18),
                  const SizedBox(width: 6),
                  Text('Setor: ${order.sector ?? '-'}'),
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
