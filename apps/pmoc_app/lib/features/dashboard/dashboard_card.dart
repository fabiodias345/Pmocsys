import 'package:flutter/material.dart';

/// Native text and touch targets over bundled, offline artwork.
class DashboardCard extends StatefulWidget {
  const DashboardCard({
    super.key,
    required this.title,
    required this.subtitle,
    required this.image,
    required this.color,
    required this.icon,
    required this.height,
    required this.onTap,
  });

  final String title;
  final String subtitle;
  final String image;
  final Color color;
  final IconData icon;
  final double height;
  final VoidCallback onTap;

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
    final radius = BorderRadius.circular(16);
    return Semantics(
      button: true,
      label: '${widget.title}. ${widget.subtitle}',
      onTap: widget.onTap,
      excludeSemantics: true,
      child: AnimatedScale(
        scale: _pressed && !reducedMotion ? .985 : 1,
        duration: duration,
        curve: Curves.easeOutCubic,
        child: AnimatedContainer(
          duration: duration,
          decoration: BoxDecoration(
            borderRadius: radius,
            boxShadow: [
              BoxShadow(
                color: widget.color.withValues(alpha: _pressed ? .25 : .09),
                blurRadius: _pressed ? 20 : 10,
                offset: const Offset(-3, 0),
              ),
            ],
          ),
          child: Material(
            color: const Color(0xFF101B25),
            borderRadius: radius,
            clipBehavior: Clip.antiAlias,
            child: Stack(
              children: [
                Positioned.fill(
                  child: Image.asset(
                    widget.image,
                    fit: BoxFit.cover,
                    alignment: Alignment.centerRight,
                    filterQuality: FilterQuality.medium,
                    errorBuilder: (_, error, stack) =>
                        const ColoredBox(color: Color(0xFF101B25)),
                  ),
                ),
                Positioned.fill(
                  child: DecoratedBox(
                    decoration: BoxDecoration(
                      gradient: LinearGradient(
                        begin: Alignment.centerLeft,
                        end: Alignment.centerRight,
                        colors: [
                          const Color(0xFF030B13).withValues(alpha: .4),
                          Colors.transparent,
                        ],
                      ),
                    ),
                  ),
                ),
                Positioned.fill(
                  child: DecoratedBox(
                    decoration: BoxDecoration(
                      gradient: LinearGradient(
                        begin: Alignment.topCenter,
                        end: Alignment.bottomCenter,
                        stops: const [0, .42, 1],
                        colors: [
                          Colors.transparent,
                          Colors.transparent,
                          const Color(0xFF030B13).withValues(alpha: .82),
                        ],
                      ),
                    ),
                  ),
                ),
                Positioned.fill(
                  child: IgnorePointer(
                    child: DecoratedBox(
                      decoration: BoxDecoration(
                        borderRadius: radius,
                        border: Border.all(
                          color: widget.color.withValues(alpha: .32),
                        ),
                      ),
                    ),
                  ),
                ),
                Positioned(
                  top: 0,
                  bottom: 0,
                  left: 0,
                  child: Container(width: 4, color: widget.color),
                ),
                InkWell(
                  onTap: widget.onTap,
                  onHighlightChanged: (value) =>
                      setState(() => _pressed = value),
                  splashColor: widget.color.withValues(alpha: .14),
                  highlightColor: widget.color.withValues(alpha: .07),
                  child: ConstrainedBox(
                    constraints: BoxConstraints(minHeight: widget.height),
                    child: Padding(
                      padding: const EdgeInsets.all(20),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Row(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Container(
                                width: 64,
                                height: 64,
                                decoration: BoxDecoration(
                                  color: const Color(
                                    0xFF101C28,
                                  ).withValues(alpha: .86),
                                  borderRadius: BorderRadius.circular(15),
                                  border: Border.all(
                                    color: widget.color.withValues(alpha: .58),
                                    width: 1.4,
                                  ),
                                  boxShadow: [
                                    BoxShadow(
                                      color: widget.color.withValues(
                                        alpha: .10,
                                      ),
                                      blurRadius: 12,
                                    ),
                                  ],
                                ),
                                child: Icon(
                                  widget.icon,
                                  color: widget.color,
                                  size: 36,
                                ),
                              ),
                              const Spacer(),
                              Icon(
                                Icons.chevron_right_rounded,
                                color: widget.color,
                                size: 29,
                              ),
                            ],
                          ),
                          SizedBox(
                            height: (widget.height - 174).clamp(14.0, 110.0),
                          ),
                          Text(
                            widget.title,
                            style: const TextStyle(
                              color: Colors.white,
                              fontSize: 29,
                              height: 1.1,
                              fontWeight: FontWeight.w700,
                              shadows: [
                                Shadow(color: Colors.black87, blurRadius: 12),
                              ],
                            ),
                          ),
                          const SizedBox(height: 5),
                          Text(
                            widget.subtitle,
                            style: const TextStyle(
                              color: Color(0xFFC0C8D0),
                              fontSize: 15,
                              height: 1.3,
                              shadows: [
                                Shadow(color: Colors.black, blurRadius: 10),
                              ],
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
