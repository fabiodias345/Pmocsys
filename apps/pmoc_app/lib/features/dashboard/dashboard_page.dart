import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import 'dashboard_card.dart';

class DashboardPage extends StatefulWidget {
  const DashboardPage({
    super.key,
    required this.onOpenServices,
    this.onOpenMachines,
    this.technicianName = 'Técnico',
    this.teamName = 'Equipe',
    this.isDemo = false,
    this.onLogout,
  });

  final VoidCallback onOpenServices;
  final VoidCallback? onOpenMachines;
  final String technicianName;
  final String teamName;
  final bool isDemo;
  final Future<void> Function()? onLogout;

  @override
  State<DashboardPage> createState() => _DashboardPageState();
}

class _DashboardPageState extends State<DashboardPage>
    with SingleTickerProviderStateMixin {
  late final AnimationController _entrance = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 650),
  );
  bool _started = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (MediaQuery.disableAnimationsOf(context)) {
      _entrance.value = 1;
      _started = true;
    } else if (!_started) {
      _started = true;
      _entrance.forward();
    }
  }

  @override
  void dispose() {
    _entrance.dispose();
    super.dispose();
  }

  void _showUnavailable(String feature) {
    ScaffoldMessenger.of(context)
      ..hideCurrentSnackBar()
      ..showSnackBar(
        SnackBar(
          content: Text('$feature ainda não está disponível no aplicativo.'),
          behavior: SnackBarBehavior.floating,
        ),
      );
  }

  Widget _reveal(int index, Widget child) {
    final animation = _entrance.drive(
      CurveTween(
        curve: Interval(
          index * .14,
          .72 + index * .14,
          curve: Curves.easeOutCubic,
        ),
      ),
    );
    return FadeTransition(
      opacity: animation,
      child: SlideTransition(
        position: animation.drive(
          Tween(begin: const Offset(0, .07), end: Offset.zero),
        ),
        child: child,
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle.light.copyWith(
        statusBarColor: Colors.transparent,
        systemNavigationBarColor: const Color(0xFF060D13),
      ),
      child: ColoredBox(
        color: const Color(0xFF060D13),
        child: Stack(
          children: [
            Positioned.fill(
              child: ExcludeSemantics(
                child: Opacity(
                  opacity: .12,
                  child: Image.asset(
                    'assets/dashboard/machines.png',
                    fit: BoxFit.cover,
                    errorBuilder: (_, error, stack) => const SizedBox.shrink(),
                  ),
                ),
              ),
            ),
            SafeArea(
              child: LayoutBuilder(
                builder: (context, constraints) {
                  final scale = MediaQuery.textScalerOf(context).scale(1);
                  final cardHeight =
                      ((constraints.maxHeight - 194) / 3).clamp(174.0, 280.0) +
                      (scale - 1).clamp(0.0, 2.0) * 76;
                  return SingleChildScrollView(
                    padding: const EdgeInsets.fromLTRB(16, 14, 16, 18),
                    child: Center(
                      child: ConstrainedBox(
                        constraints: const BoxConstraints(maxWidth: 600),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.stretch,
                          children: [
                            _header(),
                            const SizedBox(height: 22),
                            _reveal(
                              0,
                              DashboardCard(
                                title: 'Checklists',
                                subtitle: 'Executar manutenção',
                                image: 'assets/dashboard/checklists.png',
                                color: const Color(0xFF42A5FF),
                                icon: Icons.assignment_outlined,
                                height: cardHeight,
                                onTap: widget.onOpenServices,
                              ),
                            ),
                            const SizedBox(height: 14),
                            _reveal(
                              1,
                              DashboardCard(
                                title: 'Máquinas',
                                subtitle: 'Consultar equipamentos',
                                image: 'assets/dashboard/machines.png',
                                color: const Color(0xFFA5E75C),
                                icon: Icons.air_outlined,
                                height: cardHeight,
                                onTap:
                                    widget.onOpenMachines ??
                                    () => _showUnavailable('Máquinas'),
                              ),
                            ),
                            const SizedBox(height: 14),
                            _reveal(
                              2,
                              DashboardCard(
                                title: 'Relatórios',
                                subtitle: 'Visualizar resultados',
                                image: 'assets/dashboard/reports.png',
                                color: const Color(0xFFFFA04B),
                                icon: Icons.bar_chart_rounded,
                                height: cardHeight,
                                onTap: () => _showUnavailable('Relatórios'),
                              ),
                            ),
                          ],
                        ),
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

  Widget _header() {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          children: [
            const Text(
              'PMOC',
              textScaler: TextScaler.noScaling,
              style: TextStyle(
                color: Colors.white,
                fontSize: 24,
                fontWeight: FontWeight.w800,
              ),
            ),
            const Spacer(),
            Icon(
              Icons.circle,
              size: 8,
              color: widget.isDemo
                  ? const Color(0xFFFFA04B)
                  : const Color(0xFF91DD59),
            ),
            const SizedBox(width: 7),
            Flexible(
              child: Text(
                widget.isDemo ? 'Demonstração' : 'Sessão ativa',
                textAlign: TextAlign.right,
                style: const TextStyle(color: Color(0xFFBBC4CD), fontSize: 12),
              ),
            ),
          ],
        ),
        const SizedBox(height: 22),
        Row(
          children: [
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    'Olá, ${widget.technicianName}',
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      color: Colors.white,
                      fontSize: 25,
                      height: 1.15,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                  if (widget.teamName.trim().isNotEmpty) ...[
                    const SizedBox(height: 5),
                    Text(
                      widget.teamName,
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        color: Color(0xFFA6B0BB),
                        fontSize: 14,
                      ),
                    ),
                  ],
                ],
              ),
            ),
            if (widget.onLogout != null)
              IconButton(
                onPressed: widget.onLogout,
                tooltip: 'Bloquear',
                color: const Color(0xFF9DAAB7),
                icon: const Icon(Icons.lock_outline_rounded, size: 26),
              ),
          ],
        ),
      ],
    );
  }
}
