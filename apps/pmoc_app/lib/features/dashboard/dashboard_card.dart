import 'package:flutter/material.dart';

/// Photo-led dashboard actions, with one featured service and compact shortcuts.
class DashboardCard extends StatefulWidget {
  const DashboardCard({
    super.key,
    required this.title,
    required this.subtitle,
    required this.image,
    required this.color,
    required this.icon,
    required this.onTap,
    this.compact = false,
  });

  final String title;
  final String subtitle;
  final String image;
  final Color color;
  final IconData icon;
  final VoidCallback onTap;
  final bool compact;

  @override
  State<DashboardCard> createState() => _DashboardCardState();
}

class _DashboardCardState extends State<DashboardCard> {
  bool _pressed = false;

  @override
  Widget build(BuildContext context) {
    final reducedMotion = MediaQuery.disableAnimationsOf(context);
    final duration = reducedMotion
        ? Duration.zero
        : const Duration(milliseconds: 140);
    final radius = BorderRadius.circular(20);

    return Semantics(
      button: true,
      label: '${widget.title}. ${widget.subtitle}',
      onTap: widget.onTap,
      excludeSemantics: true,
      child: AnimatedScale(
        scale: _pressed && !reducedMotion ? .985 : 1,
        duration: duration,
        curve: Curves.easeOutCubic,
        child: Material(
          color: const Color(0xFF101B25),
          borderRadius: radius,
          clipBehavior: Clip.antiAlias,
          child: InkWell(
            onTap: widget.onTap,
            onHighlightChanged: (value) => setState(() => _pressed = value),
            splashColor: widget.color.withValues(alpha: .16),
            highlightColor: widget.color.withValues(alpha: .08),
            child: widget.compact
                ? _compactCard(radius)
                : _featuredCard(radius),
          ),
        ),
      ),
    );
  }

  Widget _featuredCard(BorderRadius radius) {
    return Stack(
      fit: StackFit.expand,
      children: [
        _image(Alignment.center),
        const DecoratedBox(
          decoration: BoxDecoration(
            gradient: LinearGradient(
              begin: Alignment.topCenter,
              end: Alignment.bottomCenter,
              stops: [0, .34, .62, 1],
              colors: [
                Color(0x16030B13),
                Color(0x00030B13),
                Color(0x8A030B13),
                Color(0xF5030B13),
              ],
            ),
          ),
        ),
        Align(
          alignment: Alignment.bottomCenter,
          child: Container(
            padding: const EdgeInsets.fromLTRB(14, 12, 14, 14),
            decoration: const BoxDecoration(
              gradient: LinearGradient(
                begin: Alignment.topCenter,
                end: Alignment.bottomCenter,
                colors: [Color(0x66030B13), Color(0xF5030B13)],
              ),
            ),
            child: Row(
              children: [
                _iconTile(size: 58, iconSize: 34),
                const SizedBox(width: 14),
                Expanded(
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        widget.title,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          color: Colors.white,
                          fontSize: 27,
                          height: 1.08,
                          fontWeight: FontWeight.w800,
                        ),
                      ),
                      const SizedBox(height: 4),
                      Text(
                        widget.subtitle,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          color: Color(0xFFC0C8D0),
                          fontSize: 16,
                          height: 1.2,
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(width: 8),
                _arrow(size: 46),
              ],
            ),
          ),
        ),
        _outline(radius),
      ],
    );
  }

  Widget _compactCard(BorderRadius radius) {
    return Stack(
      fit: StackFit.expand,
      children: [
        Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Expanded(
              flex: 6,
              child: Stack(
                fit: StackFit.expand,
                children: [
                  _image(Alignment.center),
                  DecoratedBox(
                    decoration: BoxDecoration(
                      gradient: LinearGradient(
                        begin: Alignment.topCenter,
                        end: Alignment.bottomCenter,
                        colors: [
                          const Color(0xFF030B13).withValues(alpha: .22),
                          Colors.transparent,
                          const Color(0xFF030B13).withValues(alpha: .38),
                        ],
                      ),
                    ),
                  ),
                  Positioned(
                    left: 12,
                    top: 12,
                    child: _iconTile(size: 48, iconSize: 27),
                  ),
                  Positioned(right: 12, bottom: 12, child: _arrow(size: 42)),
                ],
              ),
            ),
            Expanded(
              flex: 5,
              child: Container(
                color: const Color(0xFF0C1721),
                padding: const EdgeInsets.fromLTRB(14, 10, 12, 12),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    Text(
                      widget.title,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        color: Colors.white,
                        fontSize: 21,
                        height: 1.1,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                    const SizedBox(height: 5),
                    Text(
                      widget.subtitle,
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        color: Color(0xFFC0C8D0),
                        fontSize: 14,
                        height: 1.25,
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ],
        ),
        _outline(radius),
      ],
    );
  }

  Widget _image(Alignment alignment) {
    return Positioned.fill(
      child: Image.asset(
        widget.image,
        fit: BoxFit.cover,
        alignment: alignment,
        filterQuality: FilterQuality.medium,
        errorBuilder: (_, error, stack) =>
            const ColoredBox(color: Color(0xFF101B25)),
      ),
    );
  }

  Widget _iconTile({required double size, required double iconSize}) {
    return Container(
      width: size,
      height: size,
      decoration: BoxDecoration(
        color: const Color(0xFF101C28).withValues(alpha: .9),
        borderRadius: BorderRadius.circular(16),
        border: Border.all(
          color: widget.color.withValues(alpha: .88),
          width: 1.5,
        ),
      ),
      child: Icon(widget.icon, color: widget.color, size: iconSize),
    );
  }

  Widget _arrow({required double size}) {
    return Container(
      width: size,
      height: size,
      decoration: BoxDecoration(
        color: const Color(0xFF101C28).withValues(alpha: .88),
        shape: BoxShape.circle,
        border: Border.all(color: widget.color.withValues(alpha: .24)),
      ),
      child: Icon(Icons.chevron_right_rounded, color: widget.color, size: 31),
    );
  }

  Widget _outline(BorderRadius radius) {
    return Positioned.fill(
      child: IgnorePointer(
        child: DecoratedBox(
          decoration: BoxDecoration(
            borderRadius: radius,
            border: Border.all(color: widget.color.withValues(alpha: .68)),
          ),
        ),
      ),
    );
  }
}
