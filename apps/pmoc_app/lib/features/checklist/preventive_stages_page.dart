import 'package:flutter/material.dart';

import '../../services/api_client.dart';
import '../ordens_servico/services_page.dart';

class PreventiveStagesPage extends StatelessWidget {
  const PreventiveStagesPage({
    super.key,
    required this.api,
    required this.session,
  });

  final ApiClient api;
  final ApiSession session;

  void _openStage(BuildContext context, String serviceType) {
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

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: const Color(0xFF060D18),
      body: SafeArea(
        child: Column(
          children: [
            _header(context),
            Expanded(
              child: ListView(
                padding: const EdgeInsets.fromLTRB(24, 24, 24, 24),
                children: [
                  const Text(
                    'PREVENTIVA ANUAL',
                    style: TextStyle(
                      color: Colors.white,
                      fontSize: 24,
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                  const SizedBox(height: 8),
                  const Text(
                    'Escolha a unidade que será executada. Cada etapa possui checklist e evidências próprios.',
                    style: TextStyle(color: Color(0xFFB7C0CC), height: 1.4),
                  ),
                  const SizedBox(height: 24),
                  _StageCard(
                    title: 'EVAPORADORA',
                    description: 'Higienização da unidade interna',
                    icon: Icons.ac_unit_rounded,
                    color: const Color(0xFF42A5FF),
                    onTap: () => _openStage(context, 'hygienization'),
                  ),
                  const SizedBox(height: 14),
                  _StageCard(
                    title: 'CONDENSADORA',
                    description: 'Limpeza anual da unidade externa',
                    icon: Icons.outdoor_grill_rounded,
                    color: const Color(0xFF45D39A),
                    onTap: () => _openStage(context, 'condenser_cleaning'),
                  ),
                ],
              ),
            ),
          ],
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
            icon: const Icon(Icons.arrow_back_rounded),
            color: const Color(0xFFE9E7EF),
            tooltip: 'Voltar',
          ),
        ),
        const Text(
          'PREVENTIVA',
          style: TextStyle(
            color: Color(0xFFF2F0F5),
            fontFamily: 'monospace',
            fontSize: 22,
            fontWeight: FontWeight.w700,
            letterSpacing: 2,
          ),
        ),
      ],
    ),
  );
}

class _StageCard extends StatelessWidget {
  const _StageCard({
    required this.title,
    required this.description,
    required this.icon,
    required this.color,
    required this.onTap,
  });

  final String title;
  final String description;
  final IconData icon;
  final Color color;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Card(
      color: const Color(0xFF101C2B),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(12),
        child: Padding(
          padding: const EdgeInsets.all(20),
          child: Row(
            children: [
              CircleAvatar(
                backgroundColor: color.withValues(alpha: .16),
                foregroundColor: color,
                child: Icon(icon),
              ),
              const SizedBox(width: 16),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      title,
                      style: const TextStyle(
                        color: Colors.white,
                        fontWeight: FontWeight.w800,
                        letterSpacing: 1.2,
                      ),
                    ),
                    const SizedBox(height: 5),
                    Text(
                      description,
                      style: const TextStyle(color: Color(0xFFB7C0CC)),
                    ),
                  ],
                ),
              ),
              Icon(Icons.chevron_right_rounded, color: color),
            ],
          ),
        ),
      ),
    );
  }
}
