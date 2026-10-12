import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import 'dashboard_card.dart';

class DashboardPage extends StatefulWidget {
  const DashboardPage({
    super.key,
    required this.onOpenServices,
    this.onOpenMachines,
    this.onOpenReports,
    this.technicianName = 'Técnico',
    this.teamName = 'Equipe',
    this.isDemo = false,
    this.onLogout,
  });

  final VoidCallback onOpenServices;
  final VoidCallback? onOpenMachines;
  final VoidCallback? onOpenReports;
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
        child: SafeArea(
          child: LayoutBuilder(
            builder: (context, constraints) {
              final textScale = MediaQuery.textScalerOf(context).scale(1);
              final needsScroll =
                  constraints.maxHeight < 600 || textScale > 1.2;
              final content = Center(
                child: ConstrainedBox(
                  constraints: const BoxConstraints(maxWidth: 600),
                  child: Padding(
                    padding: const EdgeInsets.fromLTRB(16, 8, 16, 10),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        _header(),
                        SizedBox(height: needsScroll ? 14 : 16),
                        if (needsScroll)
                          SizedBox(height: 230, child: _featuredCard())
                        else
                          Expanded(flex: 46, child: _featuredCard()),
                        const SizedBox(height: 14),
                        if (needsScroll)
                          SizedBox(height: 270, child: _compactCards())
                        else
                          Expanded(flex: 54, child: _compactCards()),
                      ],
                    ),
                  ),
                ),
              );

              return needsScroll
                  ? SingleChildScrollView(child: content)
                  : content;
            },
          ),
        ),
      ),
    );
  }

  Widget _featuredCard() {
    return _reveal(
      0,
      DashboardCard(
        title: 'Checklists',
        subtitle: 'Executar manutenção',
        image: 'assets/dashboard/checklists.png',
        color: const Color(0xFF42A5FF),
        icon: Icons.assignment_outlined,
        onTap: widget.onOpenServices,
      ),
    );
  }

  Widget _compactCards() {
    return _reveal(
      1,
      Row(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Expanded(
            child: DashboardCard(
              title: 'Máquinas',
              subtitle: 'Consultar equipamentos',
              image: 'assets/dashboard/machines.png',
              color: const Color(0xFFA5E75C),
              icon: Icons.air_outlined,
              compact: true,
              onTap:
                  widget.onOpenMachines ?? () => _showUnavailable('Máquinas'),
            ),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: DashboardCard(
              title: 'Relatórios',
              subtitle: 'Visualizar resultados',
              image: 'assets/dashboard/reports.png',
              color: const Color(0xFFFFA04B),
              icon: Icons.bar_chart_rounded,
              compact: true,
              onTap:
                  widget.onOpenReports ?? () => _showUnavailable('Relatórios'),
            ),
          ),
        ],
      ),
    );
  }

  Widget _header() {
    final sessionColor = widget.isDemo
        ? const Color(0xFFFFA04B)
        : const Color(0xFF91DD59);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          children: [
            const Text(
              'PMOC',
              style: TextStyle(
                color: Colors.white,
                fontSize: 25,
                fontWeight: FontWeight.w800,
                letterSpacing: -.4,
              ),
            ),
            const Spacer(),
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 7),
              decoration: BoxDecoration(
                color: const Color(0xFF101C28),
                borderRadius: BorderRadius.circular(24),
                border: Border.all(color: const Color(0xFF23384A)),
              ),
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Icon(Icons.circle, size: 9, color: sessionColor),
                  const SizedBox(width: 8),
                  Text(
                    widget.isDemo ? 'Demonstração' : 'Sessão ativa',
                    style: const TextStyle(
                      color: Color(0xFFE4EAF0),
                      fontSize: 13,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
        const SizedBox(height: 15),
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
                      height: 1.1,
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                  if (widget.teamName.trim().isNotEmpty) ...[
                    const SizedBox(height: 5),
                    Text(
                      widget.teamName,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        color: Color(0xFFA6B0BB),
                        fontSize: 17,
                        height: 1.2,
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
                icon: const Icon(Icons.lock_outline_rounded, size: 25),
                constraints: const BoxConstraints(minWidth: 48, minHeight: 48),
              ),
          ],
        ),
      ],
    );
  }
}
