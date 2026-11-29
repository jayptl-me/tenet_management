import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import 'package:go_router/go_router.dart';

import '../../../core/theme/app_theme.dart';

String humanStatusLabel(Object? value) {
  final raw = value?.toString().trim() ?? '';
  if (raw.isEmpty || raw == '--') return '--';
  return raw
      .replaceAll('-', '_')
      .split('_')
      .where((part) => part.isNotEmpty)
      .map((part) => part[0].toUpperCase() + part.substring(1).toLowerCase())
      .join(' ');
}

String formatMonthLabel(Object? value) {
  final raw = value?.toString() ?? '';
  final match = RegExp(r'^(\d{4})-(\d{2})$').firstMatch(raw);
  if (match == null) return raw.isEmpty ? '--' : raw;
  final year = int.tryParse(match.group(1) ?? '');
  final month = int.tryParse(match.group(2) ?? '');
  if (year == null || month == null) return raw;
  return DateFormat('MMMM yyyy').format(DateTime(year, month));
}

class TenantBackButton extends StatelessWidget {
  const TenantBackButton({super.key});

  @override
  Widget build(BuildContext context) {
    return IconButton(
      tooltip: 'Back',
      icon: const Icon(Icons.arrow_back),
      onPressed: () {
        if (context.canPop()) {
          context.pop();
        } else {
          context.go('/tenant');
        }
      },
    );
  }
}

class PortalScaffold extends StatelessWidget {
  const PortalScaffold({
    super.key,
    required this.title,
    required this.body,
    this.actions,
    this.floatingActionButton,
  });

  final String title;
  final Widget body;
  final List<Widget>? actions;
  final Widget? floatingActionButton;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(title), actions: actions),
      floatingActionButton: floatingActionButton,
      body: SafeArea(
        child: body,
      ),
    );
  }
}

class EmptyState extends StatelessWidget {
  const EmptyState({super.key, required this.message, this.icon});

  final String message;
  final IconData? icon;

  @override
  Widget build(BuildContext context) {
    final colorScheme = Theme.of(context).colorScheme;
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(icon ?? Icons.inbox_outlined, size: 48, color: colorScheme.outline),
            const SizedBox(height: 12),
            Text(
              message,
              textAlign: TextAlign.center,
              style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                    color: colorScheme.onSurfaceVariant,
                    fontWeight: FontWeight.w600,
                  ),
            ),
          ],
        ),
      ),
    );
  }
}

/// Shown when a feature is disabled by a feature flag (API returns 403).
class FeatureDisabledWidget extends StatelessWidget {
  const FeatureDisabledWidget({
    super.key,
    this.message = 'This feature is not enabled. Contact your PG manager.',
  });

  final String message;

  @override
  Widget build(BuildContext context) {
    final colorScheme = Theme.of(context).colorScheme;
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(Icons.lock_outline, size: 48, color: colorScheme.outline),
            const SizedBox(height: 12),
            Text(
              'Feature unavailable',
              style: Theme.of(context).textTheme.titleMedium?.copyWith(
                    fontWeight: FontWeight.w800,
                    color: colorScheme.onSurface,
                  ),
            ),
            const SizedBox(height: 4),
            Text(
              message,
              textAlign: TextAlign.center,
              style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                    color: colorScheme.onSurfaceVariant,
                  ),
            ),
          ],
        ),
      ),
    );
  }
}

class ErrorBanner extends StatelessWidget {
  const ErrorBanner({super.key, required this.message});

  final String message;

  @override
  Widget build(BuildContext context) {
    final colorScheme = Theme.of(context).colorScheme;
    return Material(
      color: colorScheme.errorContainer,
      borderRadius: BorderRadius.circular(12),
      child: Padding(
        padding: const EdgeInsets.all(12),
        child: Row(
          children: [
            Icon(Icons.error_outline, color: colorScheme.error),
            const SizedBox(width: 8),
            Expanded(
              child: Text(
                message,
                style: TextStyle(
                  color: colorScheme.onErrorContainer,
                  fontWeight: FontWeight.w600,
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class StatusChip extends StatelessWidget {
  const StatusChip({super.key, required this.label});

  final String label;

  ({Color bg, Color text}) _resolveColors(BuildContext context) {
    final lower = label.trim().toLowerCase().replaceAll('-', '_');
    if (lower == 'paid' ||
        lower == 'resolved' ||
        lower == 'approved' ||
        lower == 'operational' ||
        lower == 'active' ||
        lower == 'available') {
      return (bg: AppTheme.successSoft, text: AppTheme.success);
    }
    if (lower == 'overdue' ||
        lower == 'rejected' ||
        lower == 'down' ||
        lower == 'cancelled' ||
        lower == 'inactive' ||
        lower == 'urgent') {
      return (bg: AppTheme.dangerSoft, text: AppTheme.danger);
    }
    if (lower == 'pending' ||
        lower == 'partial' ||
        lower == 'pending_verification' ||
        lower == 'in_progress' ||
        lower == 'degraded' ||
        lower == 'high' ||
        lower == 'sent') {
      return (bg: AppTheme.warningSoft, text: AppTheme.warningText);
    }
    return (
      bg: Theme.of(context).colorScheme.surfaceContainerHighest,
      text: Theme.of(context).colorScheme.onSurfaceVariant,
    );
  }

  @override
  Widget build(BuildContext context) {
    final colors = _resolveColors(context);
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
      decoration: BoxDecoration(
        color: colors.bg,
        borderRadius: BorderRadius.circular(999),
      ),
      child: Text(
        humanStatusLabel(label),
        style: TextStyle(
          fontSize: 12,
          fontWeight: FontWeight.w700,
          color: colors.text,
        ),
      ),
    );
  }
}

class ListCard extends StatelessWidget {
  const ListCard({
    super.key,
    required this.title,
    this.subtitle,
    this.trailing,
    this.onTap,
  });

  final String title;
  final String? subtitle;
  final Widget? trailing;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    return Card(
      margin: const EdgeInsets.only(bottom: 10),
      child: ListTile(
        onTap: onTap,
        title: Text(title, style: const TextStyle(fontWeight: FontWeight.w700)),
        subtitle: subtitle == null ? null : Text(subtitle!),
        trailing: trailing,
      ),
    );
  }
}

/// A pulsing shimmer block for skeleton loading states.
class SkeletonBlock extends StatefulWidget {
  const SkeletonBlock({
    super.key,
    this.width,
    this.height = 16,
    this.borderRadius = 8,
  });

  final double? width;
  final double height;
  final double borderRadius;

  @override
  State<SkeletonBlock> createState() => _SkeletonBlockState();
}

class _SkeletonBlockState extends State<SkeletonBlock>
    with SingleTickerProviderStateMixin {
  late final AnimationController _controller;
  late final Animation<double> _animation;
  bool _reduceMotion = false;

  @override
  void initState() {
    super.initState();
    _controller = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 1000),
    )..repeat(reverse: true);
    _animation = Tween<double>(begin: 0.35, end: 0.85).animate(
      CurvedAnimation(parent: _controller, curve: Curves.easeInOut),
    );
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final reduceMotion = MediaQuery.maybeOf(context)?.disableAnimations ?? false;
    if (reduceMotion != _reduceMotion) {
      _reduceMotion = reduceMotion;
      if (reduceMotion) {
        _controller.stop();
      } else {
        _controller.repeat(reverse: true);
      }
    }
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final baseColor = Theme.of(context).colorScheme.surfaceContainerHighest;
    final block = Container(
      width: widget.width,
      height: widget.height,
      decoration: BoxDecoration(
        color: baseColor,
        borderRadius: BorderRadius.circular(widget.borderRadius),
      ),
    );
    if (_reduceMotion) {
      return Opacity(opacity: 0.65, child: block);
    }
    return FadeTransition(opacity: _animation, child: block);
  }
}

/// A list of skeleton cards mimicking ListCard loading.
class SkeletonList extends StatelessWidget {
  const SkeletonList({
    super.key,
    int? count,
    int? cardCount,
    this.height,
  }) : count = cardCount ?? count ?? 4;

  final int count;
  final double? height;

  @override
  Widget build(BuildContext context) {
    return LayoutBuilder(
      builder: (context, constraints) {
        final estimatedCardHeight = (height ?? 64) + 10;
        final visibleCount = constraints.maxHeight.isFinite
            ? (constraints.maxHeight / estimatedCardHeight).floor().clamp(1, count)
            : count;
        return Column(
          children: List.generate(
            visibleCount,
            (index) => Card(
              margin: const EdgeInsets.only(bottom: 10),
              child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
                child: height != null
                    ? SkeletonBlock(height: height!)
                    : const Row(
                        children: [
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                SkeletonBlock(width: 140, height: 16),
                                SizedBox(height: 8),
                                SkeletonBlock(width: 200, height: 12),
                              ],
                            ),
                          ),
                          SizedBox(width: 12),
                          SkeletonBlock(width: 60, height: 24, borderRadius: 999),
                        ],
                      ),
              ),
            ),
          ),
        );
      },
    );
  }
}

String formatMoney(num? amount) {
  final v = amount ?? 0;
  return NumberFormat.currency(locale: 'en_IN', symbol: '₹', decimalDigits: 0)
      .format(v);
}

String formatDate(dynamic value) {
  if (value == null) return '—';
  try {
    final d = value is DateTime ? value : DateTime.parse(value.toString());
    return DateFormat('dd MMM yyyy').format(d);
  } catch (_) {
    return value.toString();
  }
}

String formatTime(dynamic value) {
  if (value == null) return '—';
  try {
    final str = value.toString().trim();
    if (str.isEmpty || str == '--') return '—';
    final hhmm = RegExp(r'^(\d{1,2}):(\d{2})').firstMatch(str);
    if (!str.contains('T') && hhmm != null) {
      final h = int.parse(hhmm.group(1)!);
      final m = int.parse(hhmm.group(2)!);
      final now = DateTime.now();
      final dt = DateTime(now.year, now.month, now.day, h, m);
      return DateFormat('hh:mm a').format(dt);
    }
    final d = value is DateTime ? value : DateTime.parse(str).toLocal();
    return DateFormat('hh:mm a').format(d);
  } catch (_) {
    return value.toString();
  }
}

