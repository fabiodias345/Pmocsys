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
    return Scaffold(
      backgroundColor: const Color(0xFF060D18),
      body: SafeArea(
        child: Container(
          decoration: const BoxDecoration(
            gradient: LinearGradient(
              begin: Alignment.topCenter,
              end: Alignment.bottomCenter,
              colors: [Color(0xFF060D18), Color(0xFF081321)],
            ),
          ),
          child: Column(
            children: [
              _header(context),
              Expanded(
                child: ListView.separated(
                  padding: const EdgeInsets.fromLTRB(24, 24, 24, 24),
                  itemCount: _visibleTypes.length,
                  separatorBuilder: (_, _) => const SizedBox(height: 12),
                  itemBuilder: (_, index) => _ChecklistTypeCard(
                    type: _visibleTypes[index],
                    onTap:
                        checklistRouteFilter(
                              _visibleTypes[index].label,
                            ) ==
                            'filter_cleaning'
                        ? () => _openFilterRoute(context)
                        : checklistRouteFilter(
                                _visibleTypes[index].label,
                              ) ==
                              'corrective'
                        ? () => _openCorrectiveRoute(context)
                        : checklistRouteFilter(
                                _visibleTypes[index].label,
                              ) ==
                              'duct'
                        ? () => _openDuctRoute(context)
                        : checklistRouteFilter(
                                _visibleTypes[index].label,
                              ) ==
                              'preventive'
                        ? () => _openPreventiveStages(context)
                        : checklistRouteFilter(
                                _visibleTypes[index].label,
                              ) ==
                              'movement'
                        ? () => _openMovementRoute(context)
                        : checklistRouteFilter(
                                _visibleTypes[index].label,
                              ) ==
                              'pressure'
                        ? () => _openPressureRoute(context)
                        : checklistRouteFilter(
                                _visibleTypes[index].label,
                              ) ==
                              'air_quality'
                        ? () => _openAirQualityRoute(context)
                        : checklistRouteFilter(
                                _visibleTypes[index].label,
                              ) ==
                              'exhaust'
                        ? () => _openSpecializedRoute(context, 'exhaust')
                        : checklistRouteFilter(
                                _visibleTypes[index].label,
                              ) ==
                              'air_curtain'
                        ? () => _openSpecializedRoute(context, 'air_curtain')
                        : () => _showPreviewMessage(
                            context,
                            _visibleTypes[index],
                          ),
                  ),
                ),
              ),
            ],
          ),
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
            icon: const Icon(Icons.menu_rounded),
            color: const Color(0xFFE9E7EF),
            iconSize: 30,
            tooltip: 'Voltar',
          ),
        ),
        const Text(
          'CHECKLISTS',
          style: TextStyle(
            color: Color(0xFFF2F0F5),
            fontFamily: 'monospace',
            fontSize: 24,
            fontWeight: FontWeight.w700,
            letterSpacing: 2.8,
          ),
        ),
      ],
    ),
  );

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

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(27),
      child: Container(
        height: 112,
        padding: const EdgeInsets.symmetric(horizontal: 16),
        decoration: BoxDecoration(
          color: const Color(0xFF0D1828),
          borderRadius: BorderRadius.circular(22),
          border: Border.all(color: const Color(0xFF354052), width: 1.6),
          boxShadow: [
            BoxShadow(
              color: type.color.withValues(alpha: .10),
              blurRadius: 26,
              spreadRadius: 1,
            ),
          ],
        ),
        child: Stack(
          children: [
            Align(
              alignment: Alignment.centerLeft,
              child: SizedBox(
                width: 100,
                child: Column(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    Icon(type.icon, color: type.color, size: 50),
                    const SizedBox(height: 5),
                    Container(
                      width: 32,
                      height: 2,
                      decoration: BoxDecoration(
                        color: type.color,
                        borderRadius: BorderRadius.circular(3),
                      ),
                    ),
                  ],
                ),
              ),
            ),
            Positioned.fill(
              left: 82,
              right: 42,
              child: Center(
                child: Text(
                  type.label,
                  textAlign: TextAlign.center,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(
                    color: Color(0xFFF5F2F7),
                    fontFamily: 'monospace',
                    fontSize: 18,
                    fontWeight: FontWeight.w700,
                    letterSpacing: 1.2,
                  ),
                ),
              ),
            ),
            Align(
              alignment: Alignment.centerRight,
              child: Icon(
                Icons.chevron_right_rounded,
                color: type.color,
                size: 30,
              ),
            ),
          ],
        ),
      ),
    );
  }
}
