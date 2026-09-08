import 'package:flutter/material.dart';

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

const checklistTypes = <ChecklistType>[
  ChecklistType(
    label: 'FILTROS',
    description: 'Limpeza de filtros',
    icon: Icons.air_rounded,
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
    icon: Icons.settings_suggest_rounded,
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
    icon: Icons.swap_horiz_rounded,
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
];

class ChecklistTypesPage extends StatelessWidget {
  const ChecklistTypesPage({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: const Color(0xFF060D18),
      body: SafeArea(
        child: Column(
          children: [
            _header(context),
            Expanded(
              child: ListView.separated(
                padding: const EdgeInsets.fromLTRB(32, 32, 32, 28),
                itemCount: checklistTypes.length,
                separatorBuilder: (_, _) => const SizedBox(height: 14),
                itemBuilder: (_, index) => _ChecklistTypeCard(
                  type: checklistTypes[index],
                  onTap: () =>
                      _showPreviewMessage(context, checklistTypes[index]),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _header(BuildContext context) => Container(
    padding: const EdgeInsets.fromLTRB(22, 12, 22, 22),
    decoration: const BoxDecoration(
      border: Border(bottom: BorderSide(color: Color(0xFF263244))),
    ),
    child: Row(
      children: [
        IconButton(
          onPressed: () => Navigator.of(context).pop(),
          icon: const Icon(Icons.menu_rounded),
          color: const Color(0xFFE9E7EF),
          iconSize: 32,
          tooltip: 'Voltar',
        ),
        const Expanded(
          child: Text(
            'CHECKLISTS',
            textAlign: TextAlign.center,
            style: TextStyle(
              color: Color(0xFFF2F0F5),
              fontFamily: 'monospace',
              fontSize: 28,
              fontWeight: FontWeight.w700,
              letterSpacing: 2.5,
            ),
          ),
        ),
        const SizedBox(width: 56),
      ],
    ),
  );

  void _showPreviewMessage(BuildContext context, ChecklistType type) {
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(content: Text('${type.label}: ${type.description}')),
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
      borderRadius: BorderRadius.circular(24),
      child: Container(
        constraints: const BoxConstraints(minHeight: 142),
        padding: const EdgeInsets.symmetric(horizontal: 22, vertical: 18),
        decoration: BoxDecoration(
          color: const Color(0xFF101B2B),
          borderRadius: BorderRadius.circular(24),
          border: Border.all(color: const Color(0xFF344154), width: 1.5),
          boxShadow: [
            BoxShadow(
              color: type.color.withValues(alpha: .08),
              blurRadius: 20,
              spreadRadius: 1,
            ),
          ],
        ),
        child: Row(
          children: [
            SizedBox(
              width: 78,
              child: Icon(type.icon, color: type.color, size: 54),
            ),
            const SizedBox(width: 18),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  Text(
                    type.label,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      color: Color(0xFFF5F2F7),
                      fontFamily: 'monospace',
                      fontSize: 22,
                      fontWeight: FontWeight.w700,
                      letterSpacing: 1.2,
                    ),
                  ),
                  const SizedBox(height: 7),
                  Text(
                    type.description,
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(
                      color: type.color.withValues(alpha: .95),
                      fontSize: 13,
                      fontWeight: FontWeight.w600,
                      height: 1.2,
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(width: 8),
            Icon(Icons.chevron_right_rounded, color: type.color, size: 34),
          ],
        ),
      ),
    );
  }
}
