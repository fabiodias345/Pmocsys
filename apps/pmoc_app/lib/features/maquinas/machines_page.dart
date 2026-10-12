import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../services/api_client.dart';
import '../../services/equipment_cache.dart';

class MachineRecord {
  const MachineRecord({
    required this.qrCode,
    required this.fuel,
    required this.model,
    required this.manufacturer,
    required this.serialNumber,
    required this.capacity,
    required this.location,
    required this.sector,
    required this.unitName,
    required this.establishment,
    required this.criticality,
  });
  final String qrCode;
  final String fuel;
  final String model;
  final String manufacturer;
  final String serialNumber;
  final String capacity;
  final String location;
  final String sector;
  final String unitName;
  final String establishment;
  final String criticality;
  String get searchText =>
      '$qrCode $fuel $model $manufacturer $serialNumber $capacity '
              '$location $sector $unitName $establishment $criticality'
          .toLowerCase();
}

class MachinesPage extends StatefulWidget {
  const MachinesPage({
    super.key,
    this.api,
    this.token,
    this.role = 'technician',
  });
  final ApiClient? api;
  final String? token;
  final String role;
  @override
  State<MachinesPage> createState() => _MachinesPageState();
}

class _MachinesPageState extends State<MachinesPage> {
  final _searchController = TextEditingController();
  final _cache = const EquipmentCache();
  List<MachineRecord> _machines = const [];
  String _search = '';
  bool _syncing = false;
  bool _creating = false;
  String? _error;
  DateTime? _lastSyncAt;

  bool get _showMachineCreation =>
      widget.role == 'admin' || widget.role == 'admin_technical';

  @override
  void initState() {
    super.initState();
    _loadMachines();
  }

  @override
  void dispose() {
    _searchController.dispose();
    super.dispose();
  }

  Future<void> _loadMachines() async {
    final cached = await _cache.read();
    if (!mounted) return;
    if (cached.items.isNotEmpty) {
      setState(() {
        _machines = cached.items.map(_fromApi).toList();
        _lastSyncAt = cached.updatedAt;
        _error = null;
      });
    }

    final api = widget.api;
    final token = widget.token;
    if (api == null || token == null || token == 'demo') {
      setState(() {
        _machines = const [];
        _error = null;
      });
      return;
    }
    try {
      final equipment = await api.fetchEquipment(token: token);
      await _cache.write(equipment);
      if (!mounted) return;
      setState(() {
        _machines = equipment.map(_fromApi).toList();
        _lastSyncAt = DateTime.now();
        _error = null;
      });
    } on ApiException catch (error) {
      if (mounted) {
        setState(() {
          _error = error.message;
        });
      }
    } catch (_) {
      if (mounted) {
        setState(() {
          _error = 'Não foi possível sincronizar agora.';
          _error = _machines.isEmpty
              ? 'NÃ£o foi possÃ­vel carregar a frota.'
              : 'Modo offline: exibindo a \u00FAltima frota sincronizada.';
        });
      }
    }
  }

  MachineRecord _fromApi(EquipmentRecord equipment) => MachineRecord(
    qrCode: equipment.qrCode?.trim().isNotEmpty == true
        ? equipment.qrCode!
        : 'Sem QR',
    fuel: equipment.fuel ?? '',
    model: equipment.model ?? '',
    manufacturer: equipment.manufacturer ?? '',
    serialNumber: equipment.serialNumber ?? '',
    capacity: equipment.capacityLabel ?? '',
    location: equipment.location ?? '',
    sector: equipment.sector ?? '',
    unitName: equipment.unitName ?? '',
    establishment: [
      equipment.establishmentCode,
      equipment.establishmentName,
    ].where((value) => value?.trim().isNotEmpty == true).join(' — '),
    criticality: equipment.criticality ?? '',
  );

  /* List<MachineRecord> _demoFleet() => [
    for (var i = 1; i <= 821; i++)
      MachineRecord(
        qrCode: 'HU-${i.toString().padLeft(4, '0')}',
        fuel: '',
        model: 'Split',
        manufacturer: '',
        serialNumber: '',
        capacity: '',
        location: 'Localização cadastrada',
        sector: '',
        unitName: 'HU',
        establishment: 'HU — Hospital Universitário',
        criticality: '',
      ),
    for (var i = 901; i <= 994; i++)
      MachineRecord(
        qrCode: 'AEHU-$i',
        fuel: '',
        model: 'Split',
        manufacturer: '',
        serialNumber: '',
        capacity: '',
        location: 'Localização cadastrada',
        sector: '',
        unitName: 'AEHU',
        establishment: 'AEHU',
        criticality: '',
      ),
  ];

  ]; */

  List<MachineRecord> get _visibleMachines {
    final value = _search.trim().toLowerCase();
    if (value.isEmpty) return _machines;
    return _machines
        .where((machine) => machine.searchText.contains(value))
        .toList();
  }

  Future<void> _sync() async {
    setState(() {
      _syncing = true;
      _error = null;
    });
    await _loadMachines();
    if (!mounted) return;
    setState(() => _syncing = false);
    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(content: Text('Lista de máquinas atualizada.')),
    );
  }

  @override
  Widget build(BuildContext context) {
    final machines = _visibleMachines;
    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle.light.copyWith(
        statusBarColor: Colors.transparent,
        systemNavigationBarColor: const Color(0xFF030D18),
      ),
      child: Scaffold(
        backgroundColor: const Color(0xFF030D18),
        body: Stack(
          children: [
            Positioned.fill(
              child: Opacity(
                opacity: .10,
                child: Image.asset(
                  'assets/dashboard/machines.png',
                  fit: BoxFit.cover,
                ),
              ),
            ),
            SafeArea(
              child: Column(
                children: [
                  Padding(
                    padding: const EdgeInsets.fromLTRB(20, 18, 20, 0),
                    child: Column(
                      children: [
                        Row(
                          children: [
                            const Expanded(
                              child: Text(
                                'Máquinas',
                                style: TextStyle(
                                  color: Colors.white,
                                  fontSize: 28,
                                  fontWeight: FontWeight.w800,
                                ),
                              ),
                            ),
                            _syncButton(),
                          ],
                        ),
                        const SizedBox(height: 18),
                        _syncPanel(),
                        const SizedBox(height: 14),
                        _searchField(),
                        const SizedBox(height: 18),
                        Row(
                          children: [
                            Expanded(
                              child: Text(
                                'Lista de máquinas (${machines.length})',
                                style: const TextStyle(
                                  color: Colors.white,
                                  fontSize: 17,
                                  fontWeight: FontWeight.w700,
                                ),
                              ),
                            ),
                          ],
                        ),
                        if (_error != null)
                          Padding(
                            padding: const EdgeInsets.only(top: 3),
                            child: Align(
                              alignment: Alignment.centerLeft,
                              child: Text(
                                _error!,
                                style: TextStyle(
                                  color: _isOfflineMessage
                                      ? const Color(0xFFFFD180)
                                      : const Color(0xFFFFB4AB),
                                  fontSize: 12,
                                ),
                              ),
                            ),
                          ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 8),
                  Expanded(
                    child: machines.isEmpty
                        ? const Center(
                            child: Text(
                              'Nenhuma máquina encontrada.',
                              style: TextStyle(color: Color(0xFFB7C5D0)),
                            ),
                          )
                        : ListView.builder(
                            padding: const EdgeInsets.fromLTRB(20, 8, 20, 18),
                            itemCount: machines.length,
                            itemBuilder: (_, index) =>
                                _machineCard(machines[index]),
                          ),
                  ),
                  if (_showMachineCreation)
                    Padding(
                      padding: const EdgeInsets.only(bottom: 12),
                      child: OutlinedButton(
                        onPressed: _creating ? null : _addMachine,
                        style: OutlinedButton.styleFrom(
                          foregroundColor: Colors.white,
                          backgroundColor: const Color(0xFF172838),
                          side: const BorderSide(color: Color(0xFF4A6880)),
                          padding: const EdgeInsets.symmetric(
                            horizontal: 23,
                            vertical: 12,
                          ),
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(11),
                          ),
                        ),
                        child: Text(
                          _creating ? 'Salvando…' : 'Adicionar Máquina',
                        ),
                      ),
                    ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _syncButton() => OutlinedButton.icon(
    onPressed: _syncing ? null : _sync,
    icon: _syncing
        ? const SizedBox.square(
            dimension: 18,
            child: CircularProgressIndicator(strokeWidth: 2),
          )
        : const Icon(Icons.sync_rounded, size: 21),
    label: const Text('Sincronizar'),
    style: OutlinedButton.styleFrom(
      foregroundColor: const Color(0xFFEAF5FF),
      side: const BorderSide(color: Color(0xFF5D8BB5)),
      backgroundColor: const Color(0xFF102638),
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 13),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
    ),
  );

  Future<void> _addMachine() async {
    final api = widget.api;
    final token = widget.token;
    if (api == null || token == null || token == 'demo') return;
    setState(() => _creating = true);
    try {
      final units = await api.fetchUnits(token: token);
      if (!mounted) return;
      if (units.isEmpty) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('Não há unidades disponíveis para cadastro.'),
          ),
        );
        return;
      }
      final equipment = await showDialog<Map<String, dynamic>>(
        context: context,
        builder: (_) => _NewMachineDialog(units: units),
      );
      if (equipment == null || !mounted) return;
      await api.createEquipment(token: token, equipment: equipment);
      await _loadMachines();
      if (mounted) {
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(const SnackBar(content: Text('Máquina cadastrada.')));
      }
    } on ApiException catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text(error.message)));
      }
    } catch (_) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('Não foi possível cadastrar a máquina.'),
          ),
        );
      }
    } finally {
      if (mounted) setState(() => _creating = false);
    }
  }

  Widget _syncPanel() => Container(
    padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
    decoration: BoxDecoration(
      color: const Color(0xFF152638).withValues(alpha: .92),
      borderRadius: BorderRadius.circular(14),
      border: Border.all(color: const Color(0xFF2A4055)),
    ),
    child: Row(
      children: [
        const Icon(
          Icons.check_circle_outline_rounded,
          color: Color(0xFFB7EFF2),
          size: 29,
        ),
        const SizedBox(width: 10),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            mainAxisSize: MainAxisSize.min,
            children: [
              Row(
                children: [
                  const Expanded(
                    child: Text(
                      'Sincronizado',
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(
                        color: Colors.white,
                        fontWeight: FontWeight.w700,
                        fontSize: 16,
                      ),
                    ),
                  ),
                  const SizedBox(width: 8),
                  Text(
                    '${_machines.length}',
                    style: const TextStyle(
                      color: Color(0xFFE0E8EF),
                      fontWeight: FontWeight.w600,
                      fontSize: 16,
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 2),
              Row(
                children: [
                  const Icon(Icons.circle, size: 7, color: Color(0xFF74DFFF)),
                  const SizedBox(width: 5),
                  Expanded(
                    child: Text(
                      _syncStatusLabel,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        color: Color(0xFFDCECF7),
                        fontWeight: FontWeight.w600,
                        fontSize: 12,
                      ),
                    ),
                  ),
                ],
              ),
            ],
          ),
        ),
      ],
    ),
  );

  String get _syncStatusLabel {
    if (widget.api == null || widget.token == 'demo') return 'Local';
    if (_lastSyncAt == null) return 'Sem dados locais';
    final value = _lastSyncAt!.toLocal();
    final day = value.day.toString().padLeft(2, '0');
    final month = value.month.toString().padLeft(2, '0');
    final hour = value.hour.toString().padLeft(2, '0');
    final minute = value.minute.toString().padLeft(2, '0');
    final prefix = _isOfflineMessage
        ? 'Offline • última atualização'
        : 'Atualizado';
    return '$prefix $day/$month $hour:$minute';
  }

  bool get _isOfflineMessage => _error?.startsWith('Modo offline') == true;

  Widget _searchField() {
    return TextField(
      controller: _searchController,
      onChanged: (value) => setState(() => _search = value),
      style: const TextStyle(color: Colors.white),
      decoration: InputDecoration(
        hintText: 'Buscar por QR, FUEL ou localização',
        hintStyle: const TextStyle(color: Color(0xFFAAB5C0)),
        prefixIcon: const Icon(
          Icons.search_rounded,
          color: Color(0xFFAABAC9),
          size: 27,
        ),
        suffixIcon: IconButton(
          onPressed: () {
            _searchController.clear();
            setState(() => _search = '');
          },
          icon: const Icon(Icons.filter_alt_outlined, color: Color(0xFFAABAC9)),
        ),
        filled: true,
        fillColor: const Color(0xFF1D2A3A),
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(14),
          borderSide: const BorderSide(color: Color(0xFF637182)),
        ),
      ),
    );
  }

  Widget _machineCard(MachineRecord machine) => Container(
    margin: const EdgeInsets.only(bottom: 6),
    decoration: BoxDecoration(
      color: const Color(0xFF112536).withValues(alpha: .96),
      borderRadius: BorderRadius.circular(12),
      border: Border.all(color: const Color(0xFF344B60)),
    ),
    child: ListTile(
      dense: true,
      contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 5),
      title: Row(
        children: [
          Expanded(
            child: Text(
              machine.qrCode,
              style: const TextStyle(
                color: Colors.white,
                fontSize: 17,
                fontWeight: FontWeight.w800,
              ),
            ),
          ),
        ],
      ),
      subtitle: Padding(
        padding: const EdgeInsets.only(top: 3),
        child: Text(
          'FUEL: ${_valueOrUnknown(machine.fuel)} • Local: ${_valueOrUnknown(machine.location)}',
          maxLines: 2,
          overflow: TextOverflow.ellipsis,
          style: const TextStyle(
            color: Color(0xFFC3CDD6),
            fontSize: 12.5,
            height: 1.2,
          ),
        ),
      ),
      trailing: const Icon(
        Icons.chevron_right_rounded,
        color: Color(0xFFB1C0CE),
        size: 24,
      ),
      onTap: () => _showMachineDetails(machine),
    ),
  );

  String _valueOrUnknown(String value) =>
      value.trim().isEmpty ? 'Não informado' : value.trim();

  void _showMachineDetails(MachineRecord machine) {
    showDialog<void>(
      context: context,
      builder: (context) => AlertDialog(
        title: Text(machine.qrCode),
        content: SingleChildScrollView(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            mainAxisSize: MainAxisSize.min,
            children: [
              _detailRow('QR Code', machine.qrCode),
              _detailRow('FUEL', machine.fuel),
              _detailRow('Tipo / equipamento', machine.model),
              _detailRow('Marca', machine.manufacturer),
              _detailRow('Número de série', machine.serialNumber),
              _detailRow('Capacidade', machine.capacity),
              _detailRow('Estabelecimento', machine.establishment),
              _detailRow('Setor', machine.sector),
              _detailRow('Local', machine.location),
              _detailRow('Unidade', machine.unitName),
              _detailRow('Criticidade', machine.criticality),
            ],
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(context).pop(),
            child: const Text('Fechar'),
          ),
        ],
      ),
    );
  }

  Widget _detailRow(String label, String value) => Padding(
    padding: const EdgeInsets.only(bottom: 10),
    child: RichText(
      text: TextSpan(
        style: Theme.of(context).textTheme.bodyMedium,
        children: [
          TextSpan(
            text: '$label: ',
            style: const TextStyle(fontWeight: FontWeight.w700),
          ),
          TextSpan(text: _valueOrUnknown(value)),
        ],
      ),
    ),
  );
}

class _NewMachineDialog extends StatefulWidget {
  const _NewMachineDialog({required this.units});
  final List<UnitRecord> units;

  @override
  State<_NewMachineDialog> createState() => _NewMachineDialogState();
}

class _NewMachineDialogState extends State<_NewMachineDialog> {
  final _formKey = GlobalKey<FormState>();
  final _controllers = <String, TextEditingController>{
    for (final field in [
      'fuel',
      'qrCode',
      'model',
      'manufacturer',
      'serialNumber',
      'capacityLabel',
      'location',
      'sector',
      'criticality',
    ])
      field: TextEditingController(),
  };
  late int _unitId = widget.units.first.id;

  @override
  void dispose() {
    for (final controller in _controllers.values) {
      controller.dispose();
    }
    super.dispose();
  }

  String _unitLabel(UnitRecord unit) => [
    if ((unit.establishmentCode ?? '').isNotEmpty) unit.establishmentCode!,
    if ((unit.clientName ?? '').isNotEmpty) unit.clientName!,
    unit.name,
  ].join(' · ');

  Widget _field(String name, String label, {bool required = false}) => Padding(
    padding: const EdgeInsets.only(bottom: 12),
    child: TextFormField(
      controller: _controllers[name],
      textCapitalization: TextCapitalization.sentences,
      decoration: InputDecoration(
        labelText: label,
        border: const OutlineInputBorder(),
      ),
      validator: required
          ? (value) => value == null || value.trim().isEmpty
                ? 'Campo obrigatório.'
                : null
          : null,
    ),
  );

  @override
  Widget build(BuildContext context) => AlertDialog(
    title: const Text('Adicionar máquina'),
    content: SizedBox(
      width: 420,
      child: Form(
        key: _formKey,
        child: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              DropdownButtonFormField<int>(
                value: _unitId,
                isExpanded: true,
                decoration: const InputDecoration(
                  labelText: 'Unidade',
                  border: OutlineInputBorder(),
                ),
                items: widget.units
                    .map(
                      (unit) => DropdownMenuItem(
                        value: unit.id,
                        child: Text(
                          _unitLabel(unit),
                          overflow: TextOverflow.ellipsis,
                        ),
                      ),
                    )
                    .toList(),
                onChanged: (value) {
                  if (value != null) setState(() => _unitId = value);
                },
              ),
              const SizedBox(height: 12),
              _field('model', 'Equipamento', required: true),
              _field('fuel', 'FUEL / identificador'),
              _field('qrCode', 'QR Code'),
              _field('manufacturer', 'Marca'),
              _field('serialNumber', 'Número de série'),
              _field('capacityLabel', 'Capacidade'),
              _field('location', 'Localização'),
              _field('sector', 'Setor'),
              _field('criticality', 'Criticidade'),
            ],
          ),
        ),
      ),
    ),
    actions: [
      TextButton(
        onPressed: () => Navigator.pop(context),
        child: const Text('Cancelar'),
      ),
      FilledButton(
        onPressed: () {
          if (!_formKey.currentState!.validate()) return;
          String? value(String name) {
            final text = _controllers[name]!.text.trim();
            return text.isEmpty ? null : text;
          }

          Navigator.pop(context, <String, dynamic>{
            'unitId': _unitId,
            'model': value('model'),
            'fuel': value('fuel'),
            'qrCode': value('qrCode'),
            'manufacturer': value('manufacturer'),
            'serialNumber': value('serialNumber'),
            'capacityLabel': value('capacityLabel'),
            'location': value('location'),
            'sector': value('sector'),
            'criticality': value('criticality'),
          });
        },
        child: const Text('Salvar máquina'),
      ),
    ],
  );
}
