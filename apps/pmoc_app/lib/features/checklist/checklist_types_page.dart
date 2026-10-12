import 'package:flutter/material.dart';

import '../../services/api_client.dart';
import '../ordens_servico/services_page.dart';
import '../avaliacoes/room_evaluations_page.dart';
import 'checklist_page.dart';
import 'preventive_stages_page.dart';

class ChecklistType {
  const ChecklistType({
    required this.label,
    required this.description,
    required this.icon,
    required this.color,
  });

  final String label;
  final String description;
  final IconData icon;
  final Color color;
}

// Os textos completos permanecem vinculados à ETP para a próxima etapa.
const checklistTypes = <ChecklistType>[
  ChecklistType(
    label: 'FILTROS',
    description: 'Limpeza de filtros',
    icon: Icons.filter_alt_rounded,
    color: Color(0xFF24C5C8),
  ),
  ChecklistType(
    label: 'DUTOS',
    description: 'Limpeza de dutos fancoil',
    icon: Icons.air_rounded,
    color: Color(0xFF45D39A),
  ),
  ChecklistType(
    label: 'PREVENTIVA',
    description: 'Manutenção preventiva completa',
    icon: Icons.verified_rounded,
    color: Color(0xFF287DFF),
  ),
  ChecklistType(
    label: 'CORRETIVA',
    description: 'Manutenção corretiva',
    icon: Icons.build_rounded,
    color: Color(0xFFFF7A20),
  ),
  ChecklistType(
    label: 'MOVIMENTAÇÃO',
    description: 'Movimentação',
    icon: Icons.sync_alt_rounded,
    color: Color(0xFF9A63FF),
  ),
  ChecklistType(
    label: 'PRESSÃO',
    description: 'Controle de pressão de salas',
    icon: Icons.speed_rounded,
    color: Color(0xFFFFC329),
  ),
  ChecklistType(
    label: 'QUALIDADE DO AR',
    description: 'QAI — Qualidade do Ar Interior',
    icon: Icons.cloud_rounded,
    color: Color(0xFF29C7C9),
  ),
  ChecklistType(
    label: 'EXAUSTÃO',
    description: 'Exaustão',
    icon: Icons.toys_rounded,
    color: Color(0xFFFF4F56),
  ),
  ChecklistType(
    label: 'CORTINA DE AR',
    description: 'Manutencao de cortina de ar',
    icon: Icons.wind_power_rounded,
    color: Color(0xFF63B3FF),
  ),
];

final checklistTypesInDisplayOrder = <ChecklistType>[
  checklistTypes[0],
  checklistTypes[2],
  checklistTypes[3],
  checklistTypes[1],
  checklistTypes[4],
  checklistTypes[7],
  checklistTypes[8],
  checklistTypes[5],
];

String? checklistRouteFilter(String label) => switch (label) {
  'FILTROS' => 'filter_cleaning',
  'DUTOS' => 'duct',
  'CORRETIVA' => 'corrective',
  'PREVENTIVA' => 'preventive',
  'MOVIMENTAÇÃO' => 'movement',
  'PRESSÃO' => 'pressure',
  'QUALIDADE DO AR' => 'air_quality',
  'EXAUSTÃO' => 'exhaust',
  'CORTINA DE AR' => 'air_curtain',
  _ => null,
};

class ChecklistTypesPage extends StatelessWidget {
  const ChecklistTypesPage({
    super.key,
    required this.api,
    required this.session,
  });

  final ApiClient api;
  final ApiSession session;

  List<ChecklistType> get _visibleTypes =>
      session.team['role'] == 'qai_temporary'
      ? [checklistTypes[6]]
      : checklistTypesInDisplayOrder;

  @override
  Widget build(BuildContext context) {
    final types = _visibleTypes;
    return Scaffold(
      backgroundColor: const Color(0xFFF2F7F5),
      appBar: AppBar(
        backgroundColor: const Color(0xFF07434C),
        foregroundColor: Colors.white,
        title: const Text('Checklists'),
        leading: IconButton(
          onPressed: () => Navigator.of(context).pop(),
          icon: const Icon(Icons.arrow_back_rounded),
          tooltip: 'Voltar',
        ),
      ),
      body: SafeArea(
        top: false,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Padding(
              padding: EdgeInsets.fromLTRB(16, 12, 16, 8),
              child: Text(
                'Selecione o tipo de serviço',
                style: TextStyle(color: Color(0xFF526C70), fontSize: 16),
              ),
            ),
            Expanded(
              child: LayoutBuilder(
                builder: (context, constraints) {
                  final rows = (types.length / 2).ceil();
                  final textScale = MediaQuery.textScalerOf(context).scale(1);
                  // Em telas pequenas ou com fonte ampliada, preservar leitura e toque.
                  final minHeight = textScale > 1.3 ? 140.0 : 108.0;
                  final availableHeight =
                      (constraints.maxHeight - 24 - (rows - 1) * 10) / rows;
                  return GridView.builder(
                    padding: const EdgeInsets.fromLTRB(16, 4, 16, 20),
                    gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
                      crossAxisCount: 2,
                      crossAxisSpacing: 10,
                      mainAxisSpacing: 10,
                      mainAxisExtent: availableHeight.clamp(minHeight, 180.0),
                    ),
                    itemCount: types.length,
                    itemBuilder: (_, index) => _ChecklistTypeCard(
                      type: types[index],
                      onTap:
                          checklistRouteFilter(_visibleTypes[index].label) ==
                              'filter_cleaning'
                          ? () => _openFilterRoute(context)
                          : checklistRouteFilter(_visibleTypes[index].label) ==
                                'corrective'
                          ? () => _openCorrectiveRoute(context)
                          : checklistRouteFilter(_visibleTypes[index].label) ==
                                'duct'
                          ? () => _openDuctRoute(context)
                          : checklistRouteFilter(_visibleTypes[index].label) ==
                                'preventive'
                          ? () => _openPreventiveStages(context)
                          : checklistRouteFilter(_visibleTypes[index].label) ==
                                'movement'
                          ? () => _openMovementRoute(context)
                          : checklistRouteFilter(_visibleTypes[index].label) ==
                                'pressure'
                          ? () => _openPressureRoute(context)
                          : checklistRouteFilter(_visibleTypes[index].label) ==
                                'air_quality'
                          ? () => _openAirQualityRoute(context)
                          : checklistRouteFilter(_visibleTypes[index].label) ==
                                'exhaust'
                          ? () => _openSpecializedRoute(context, 'exhaust')
                          : checklistRouteFilter(_visibleTypes[index].label) ==
                                'air_curtain'
                          ? () => _openSpecializedRoute(context, 'air_curtain')
                          : () => _showPreviewMessage(
                              context,
                              _visibleTypes[index],
                            ),
                    ),
                  );
                },
              ),
            ),
          ],
        ),
      ),
    );
  }

  void _showPreviewMessage(BuildContext context, ChecklistType type) {
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(content: Text('${type.label}: ${type.description}')),
    );
  }

  void _openFilterRoute(BuildContext context) {
    Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => ServicesPage(
          api: api,
          session: session,
          serviceTypeFilter: 'filter_cleaning',
        ),
      ),
    );
  }

  void _openCorrectiveRoute(BuildContext context) {
    Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => ServicesPage(
          api: api,
          session: session,
          serviceTypeFilter: 'corrective',
        ),
      ),
    );
  }

  void _openDuctRoute(BuildContext context) {
    Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) =>
            ServicesPage(api: api, session: session, serviceTypeFilter: 'duct'),
      ),
    );
  }

  void _openPreventiveStages(BuildContext context) {
    Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => PreventiveStagesPage(api: api, session: session),
      ),
    );
  }

  void _openMovementRoute(BuildContext context) {
    Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => ServicesPage(
          api: api,
          session: session,
          serviceTypeFilter: 'movement',
        ),
      ),
    );
  }

  void _openPressureRoute(BuildContext context) {
    Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => ServicesPage(
          api: api,
          session: session,
          serviceTypeFilter: 'pressure',
        ),
      ),
    );
  }

  void _openAirQualityRoute(BuildContext context) {
    if (session.team['role'] == 'qai_temporary') {
      Navigator.of(context).push(
        MaterialPageRoute<void>(
          builder: (_) => RoomEvaluationsPage(api: api, session: session),
        ),
      );
      return;
    }
    _openSpecializedRoute(context, 'air_quality');
  }

  void _openSpecializedRoute(BuildContext context, String serviceType) {
    Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => ServicesPage(
          api: api,
          session: session,
          serviceTypeFilter: serviceType,
        ),
      ),
    );
  }

  // ignore: unused_element
  void _openFilterChecklist(BuildContext context) {
    const service = ServiceRecord(
      id: 'FUEL-DEMO-001',
      equipment: 'Split 24.000 BTU',
      location: 'HU · Bloco A · Sala 102',
      scheduledFor: 'Hoje',
      status: ServiceStatus.pending,
    );
    const checklist = RouteChecklist(
      id: 1,
      serviceType: 'filter_cleaning',
      version: 1,
      fields: [
        ChecklistField(
          id: 1,
          label: 'Equipamento e disjuntor desligados?',
          fieldType: 'yes_no',
          required: true,
        ),
        ChecklistField(
          id: 2,
          label: 'Filtro retirado com cuidado (sem danificar aletas)?',
          fieldType: 'yes_no',
          required: true,
        ),
        ChecklistField(
          id: 3,
          label: 'Filtro lavado com água e produto ANVISA?',
          fieldType: 'yes_no',
          required: true,
        ),
        ChecklistField(
          id: 4,
          label: 'Utilizou escova macia sem danificar a malha?',
          fieldType: 'yes_no',
          required: true,
        ),
        ChecklistField(
          id: 5,
          label: 'Secagem natural e completa?',
          fieldType: 'yes_no',
          required: true,
        ),
        ChecklistField(
          id: 6,
          label: 'Malha do filtro íntegra?',
          fieldType: 'yes_no',
          required: true,
        ),
        ChecklistField(
          id: 7,
          label: 'Após secar, filtro recolocado corretamente?',
          fieldType: 'yes_no',
          required: true,
        ),
        ChecklistField(
          id: 8,
          label: 'Equipamento ligado e funcionando após o serviço?',
          fieldType: 'yes_no',
          required: true,
        ),
        ChecklistField(
          id: 9,
          label: 'Foto do filtro limpo reinstalado',
          fieldType: 'photo',
          required: true,
        ),
        ChecklistField(
          id: 10,
          label: 'Assinatura do responsável do setor',
          fieldType: 'signature',
          required: true,
        ),
        ChecklistField(
          id: 11,
          label: 'Limpeza externa do gabinete realizada?',
          fieldType: 'yes_no',
          required: true,
        ),
        ChecklistField(
          id: 12,
          label: 'Dreno desobstruido?',
          fieldType: 'yes_no',
          required: true,
        ),
        ChecklistField(
          id: 13,
          label: 'Temperatura de entrada',
          fieldType: 'number',
          required: true,
          unit: '°C',
        ),
        ChecklistField(
          id: 14,
          label: 'Temperatura de insuflamento',
          fieldType: 'number',
          required: true,
          unit: '°C',
        ),
        ChecklistField(
          id: 15,
          label: 'Status geral',
          fieldType: 'status',
          required: true,
        ),
      ],
    );
    Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => ChecklistPage(
          service: service,
          checklist: checklist,
          onComplete: () {},
        ),
      ),
    );
  }
}

class _ChecklistTypeCard extends StatelessWidget {
  const _ChecklistTypeCard({required this.type, required this.onTap});

  final ChecklistType type;
  final VoidCallback onTap;

  String get _label => switch (type.label) {
    'MOVIMENTAÇÃO' => 'Movimentação',
    'CORTINA DE AR' => 'Cortina de ar',
    'QUALIDADE DO AR' => 'Qualidade do ar',
    _ => type.label[0] + type.label.substring(1).toLowerCase(),
  };

  Color get _accent => switch (type.label) {
    'FILTROS' || 'CORTINA DE AR' => const Color(0xFF086A9B),
    'PREVENTIVA' => const Color(0xFF087443),
    'CORRETIVA' => const Color(0xFFC24B08),
    'DUTOS' => const Color(0xFF52676B),
    'MOVIMENTAÇÃO' => const Color(0xFF6947B2),
    'EXAUSTÃO' => const Color(0xFFB62C45),
    'PRESSÃO' => const Color(0xFF926900),
    _ => const Color(0xFF0B6670),
  };

  @override
  Widget build(BuildContext context) {
    return Material(
      color: const Color(0xFFF7FAF8),
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(14),
        side: const BorderSide(color: Color(0xFFD8E8E2)),
      ),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 8),
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Container(
                width: 46,
                height: 46,
                decoration: BoxDecoration(
                  color: _accent.withValues(alpha: .10),
                  shape: BoxShape.circle,
                ),
                child: Icon(type.icon, color: _accent, size: 28),
              ),
              const SizedBox(height: 8),
              Text(
                _label,
                textAlign: TextAlign.center,
                style: const TextStyle(
                  color: Color(0xFF102C32),
                  fontSize: 16,
                  height: 1.15,
                  fontWeight: FontWeight.w600,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
