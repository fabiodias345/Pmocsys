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
];

class ChecklistTypesPage extends StatelessWidget {
  const ChecklistTypesPage({super.key});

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
                  padding: const EdgeInsets.fromLTRB(32, 32, 32, 28),
                  itemCount: checklistTypes.length,
                  separatorBuilder: (_, _) => const SizedBox(height: 24),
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
      ),
    );
  }

  Widget _header(BuildContext context) => Container(
    height: 104,
    padding: const EdgeInsets.symmetric(horizontal: 28),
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
            iconSize: 36,
            tooltip: 'Voltar',
          ),
        ),
        const Text(
          'CHECKLISTS',
          style: TextStyle(
            color: Color(0xFFF2F0F5),
            fontFamily: 'monospace',
            fontSize: 29,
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
        height: 174,
        padding: const EdgeInsets.symmetric(horizontal: 28),
        decoration: BoxDecoration(
          color: const Color(0xFF0D1828),
          borderRadius: BorderRadius.circular(27),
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
                width: 140,
                child: Column(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    Icon(type.icon, color: type.color, size: 72),
                    const SizedBox(height: 10),
                    Container(
                      width: 44,
                      height: 3,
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
              left: 116,
              right: 50,
              child: Center(
                child: Text(
                  type.label,
                  textAlign: TextAlign.center,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(
                    color: Color(0xFFF5F2F7),
                    fontFamily: 'monospace',
                    fontSize: 25,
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
                size: 42,
              ),
            ),
          ],
        ),
      ),
    );
  }
}
