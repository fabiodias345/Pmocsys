import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../services/api_client.dart';

class MachineRecord {
  const MachineRecord({
    required this.qrCode,
    required this.fuel,
    required this.type,
    required this.installation,
  });
  final String qrCode;
  final String fuel;
  final String type;
  final String installation;
  String get searchText => '$qrCode $fuel $type $installation'.toLowerCase();
}

class MachinesPage extends StatefulWidget {
  const MachinesPage({super.key, this.api, this.token});
  final ApiClient? api;
  final String? token;
  @override
  State<MachinesPage> createState() => _MachinesPageState();
}

class _MachinesPageState extends State<MachinesPage> {
  final _searchController = TextEditingController();
  List<MachineRecord> _machines = const [];
  String _search = '';
  bool _syncing = false;
  String? _error;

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
    final api = widget.api;
    final token = widget.token;
    if (api == null || token == null || token == 'demo') {
      setState(() => _machines = _demoFleet());
      return;
    }
    try {
      final equipment = await api.fetchEquipment(token: token);
      if (!mounted) return;
      setState(() => _machines = equipment.map(_fromApi).toList());
    } on ApiException catch (error) {
      if (mounted)
        setState(() {
          _error = error.message;
          _machines = _demoFleet();
        });
    } catch (_) {
      if (mounted)
        setState(() {
          _error = 'Não foi possível sincronizar agora.';
          _machines = _demoFleet();
        });
    }
  }

  MachineRecord _fromApi(EquipmentRecord equipment) => MachineRecord(
    qrCode: equipment.qrCode?.trim().isNotEmpty == true
        ? equipment.qrCode!
        : 'Sem QR',
    fuel: equipment.fuel ?? '',
    type: equipment.model?.trim().isNotEmpty == true
        ? equipment.model!
        : 'Equipamento de climatização',
    installation: [equipment.location, equipment.sector, equipment.unitName]
        .where((value) => value?.trim().isNotEmpty == true)
        .join(' • ')
        .ifEmpty('Localização não informada'),
  );

  List<MachineRecord> _demoFleet() => [
    for (var i = 1; i <= 821; i++)
      MachineRecord(
        qrCode: 'HU-${i.toString().padLeft(4, '0')}',
        fuel: '',
        type: 'Equipamento de climatização',
        installation: 'Localização cadastrada',
      ),
    for (var i = 901; i <= 994; i++)
      MachineRecord(
        qrCode: 'AEHU-$i',
        fuel: '',
        type: 'Equipamento de climatização',
        installation: 'Localização cadastrada',
      ),
  ];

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
                            TextButton.icon(
                              onPressed: _syncing ? null : _sync,
                              icon: const Icon(Icons.sync_rounded, size: 18),
                              label: const Text('Atualizar'),
                              style: TextButton.styleFrom(
                                foregroundColor: const Color(0xFF8EC9FF),
                                padding: EdgeInsets.zero,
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
                                style: const TextStyle(
                                  color: Color(0xFFFFB4AB),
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
                            padding: const EdgeInsets.fromLTRB(20, 0, 20, 18),
                            itemCount: machines.length,
                            itemBuilder: (_, index) =>
                                _machineCard(machines[index]),
                          ),
                  ),
                  Padding(
                    padding: const EdgeInsets.only(bottom: 12),
                    child: OutlinedButton(
                      onPressed: () => ScaffoldMessenger.of(context).showSnackBar(
                        const SnackBar(
                          content: Text(
                            'Cadastro de máquinas será disponibilizado em uma próxima etapa.',
                          ),
                        ),
                      ),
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
                      child: const Text('Adicionar Máquina'),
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

  Widget _syncPanel() => Container(
    padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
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
        const SizedBox(width: 12),
        const Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                'Sincronizado',
                style: TextStyle(
                  color: Colors.white,
                  fontWeight: FontWeight.w700,
                  fontSize: 16,
                ),
              ),
              SizedBox(height: 3),
              Text(
                '915 equipamentos cadastrados',
                style: TextStyle(color: Color(0xFFE0E8EF)),
              ),
            ],
          ),
        ),
        const Icon(Icons.circle, size: 8, color: Color(0xFF74DFFF)),
        const SizedBox(width: 5),
        Text(
          widget.api == null || widget.token == 'demo' ? 'Local' : 'Online',
          style: const TextStyle(
            color: Color(0xFFDCECF7),
            fontWeight: FontWeight.w600,
          ),
        ),
      ],
    ),
  );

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
      contentPadding: const EdgeInsets.symmetric(horizontal: 10, vertical: 2),
      leading: ClipRRect(
        borderRadius: BorderRadius.circular(9),
        child: SizedBox(
          width: 58,
          height: 58,
          child: Image.asset(
            'assets/dashboard/machines.png',
            fit: BoxFit.cover,
          ),
        ),
      ),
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
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 3),
            decoration: BoxDecoration(
              color: const Color(0xFF064437),
              borderRadius: BorderRadius.circular(7),
            ),
            child: const Text(
              '• Ativa',
              style: TextStyle(
                color: Color(0xFF7DE0A9),
                fontSize: 11,
                fontWeight: FontWeight.w700,
              ),
            ),
          ),
        ],
      ),
      subtitle: Padding(
        padding: const EdgeInsets.only(top: 3),
        child: Text(
          '${machine.type} • ${machine.installation}',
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
      onTap: () {},
    ),
  );
}

extension on String {
  String ifEmpty(String fallback) => trim().isEmpty ? fallback : this;
}
