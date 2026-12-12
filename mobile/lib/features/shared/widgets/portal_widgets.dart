import 'package:material_ui/material_ui.dart';
import 'package:intl/intl.dart';
import 'package:go_router/go_router.dart';

import '../../../core/theme/app_theme.dart';

String humanStatusLabel(Object? value) {
  final raw = value?.toString().trim() ?? '';
  if (raw.isEmpty || raw == '--') return '--';
  if (raw.replaceAll('-', '_').toLowerCase() == 'pending_verification') {
    return 'Awaiting verification';
  }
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

String humanizeMonthText(Object? value) {
  final raw = value?.toString() ?? '';
  return raw.replaceAllMapped(RegExp(r'\b(20\d{2}-\d{2})\b'), (match) {
    return formatMonthLabel(match.group(1));
  });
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

/// The body of a bottom sheet.
///
/// The home indicator is cleared here once, so no sheet body works out its own
/// bottom inset. `showModalBottomSheet` keeps the bottom inset but drops the
/// top one, so a body without a `SafeArea` puts its last row under the gesture
/// area; the inset arithmetic lives here instead of in ten call sites.
///
/// A keyboard is lifted by hand: `MediaQuery.padding.bottom` is derived from
/// `viewInsets`, so while the keyboard is up `SafeArea` no longer moves the
/// body and the keyboard would cover it.
///
/// [horizontal] exists for the sheets that are full-bleed by design (0) or on
/// the wider auth grid (24); everywhere else it is the project's own 20.
class PortalSheetBody extends StatelessWidget {
  const PortalSheetBody({
    super.key,
    required this.child,
    this.top = 8,
    this.bottomGap = 20,
    this.horizontal = 20,
  });

  final Widget child;
  final double top;
  final double bottomGap;
  final double horizontal;

  @override
  Widget build(BuildContext context) {
    return SafeArea(
      top: false,
      child: Padding(
        padding: EdgeInsets.fromLTRB(
          horizontal,
          top,
          horizontal,
          bottomGap + MediaQuery.viewInsetsOf(context).bottom,
        ),
        child: child,
      ),
    );
  }
}

/// Empty state panel.
///
/// An empty state must never be a dead end:
/// - [hint] says in words what happens next, or that nothing is needed.
/// - [actionLabel] + [onAction] render a real button wired to a real route or
///   handler. When there is no next step, leave the action out and say so in
///   the hint instead of showing a panel that leads nowhere.
class EmptyState extends StatelessWidget {
  const EmptyState({
    super.key,
    required this.message,
    this.icon,
    this.hint,
    this.actionLabel,
    this.onAction,
  });

  final String message;
  final IconData? icon;
  final String? hint;
  final String? actionLabel;
  final VoidCallback? onAction;

  bool get _hasAction => actionLabel != null && onAction != null;

  @override
  Widget build(BuildContext context) {
    final colorScheme = Theme.of(context).colorScheme;
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(icon ?? Icons.inbox_outlined,
                size: 48, color: colorScheme.outline),
            const SizedBox(height: 12),
            Text(
              message,
              textAlign: TextAlign.center,
              style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                    color: colorScheme.onSurfaceVariant,
                    fontWeight: FontWeight.w600,
                  ),
            ),
            if (hint != null) ...[
              const SizedBox(height: 6),
              Text(
                hint!,
                textAlign: TextAlign.center,
                style: Theme.of(context).textTheme.bodySmall?.copyWith(
                      color: colorScheme.onSurfaceVariant,
                    ),
              ),
            ],
            if (_hasAction) ...[
              const SizedBox(height: 16),
              SizedBox(
                width: 240,
                child: FilledButton.tonal(
                  onPressed: onAction,
                  child: Text(actionLabel!),
                ),
              ),
            ],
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

/// A permission failure is not retryable by the same resident account.
/// It gives one safe route back and names the office as the place to ask.
class PermissionDeniedPanel extends StatelessWidget {
  const PermissionDeniedPanel({
    super.key,
    required this.message,
    required this.backLabel,
    required this.onBack,
  });

  final String message;
  final String backLabel;
  final VoidCallback onBack;

  @override
  Widget build(BuildContext context) {
    final colorScheme = Theme.of(context).colorScheme;
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(Icons.lock_outline, size: 48, color: colorScheme.error),
            const SizedBox(height: 12),
            Text(
              message,
              textAlign: TextAlign.center,
              style: Theme.of(context).textTheme.titleSmall?.copyWith(
                    color: colorScheme.onSurface,
                    fontWeight: FontWeight.w800,
                  ),
            ),
            const SizedBox(height: 8),
            Text(
              'Ask the office if you think this account should have access.',
              textAlign: TextAlign.center,
              style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                    color: colorScheme.onSurfaceVariant,
                  ),
            ),
            const SizedBox(height: 16),
            SizedBox(
              width: 240,
              child: FilledButton.tonal(
                onPressed: onBack,
                child: Text(backLabel),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class ErrorBanner extends StatelessWidget {
  const ErrorBanner({
    super.key,
    required this.message,
    this.onRetry,
    this.retryLabel = 'Retry',
  });

  final String message;

  /// When set, the banner offers a retry so a failed request is recoverable
  /// without leaving the screen.
  final VoidCallback? onRetry;
  final String retryLabel;

  @override
  Widget build(BuildContext context) {
    final colorScheme = Theme.of(context).colorScheme;
    return Semantics(
      container: true,
      liveRegion: true,
      label: message,
      child: Material(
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
              if (onRetry != null) ...[
                const SizedBox(width: 8),
                TextButton(
                  onPressed: onRetry,
                  style: TextButton.styleFrom(
                    foregroundColor: colorScheme.onErrorContainer,
                  ),
                  child: Text(retryLabel),
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}

class StatusChip extends StatelessWidget {
  const StatusChip({super.key, required this.label});

  final String label;

  /// Every status the API can return must land on a deliberate colour.
  /// Anything not listed here falls back to the neutral tone, so new
  /// statuses stay visible as "unknown" instead of pretending to be fine.
  ({Color bg, Color text}) _resolveColors(BuildContext context) {
    final lower = label.trim().toLowerCase().replaceAll('-', '_');

    // Settled, approved or finished work.
    if (lower == 'paid' ||
        lower == 'resolved' ||
        lower == 'approved' ||
        lower == 'operational' ||
        lower == 'active' ||
        lower == 'available' ||
        lower == 'arrived' ||
        lower == 'converted' ||
        lower == 'completed' ||
        lower == 'present') {
      return (bg: AppTheme.successSoft, text: AppTheme.success);
    }

    // Closed and nothing pending: the visitor has already left. The three
    // visitor states are a progression, so they must not share one tone.
    if (lower == 'departed') {
      return (bg: AppTheme.infoSoft, text: AppTheme.info);
    }

    // Refused, failed or lost work.
    if (lower == 'overdue' ||
        lower == 'rejected' ||
        lower == 'down' ||
        lower == 'cancelled' ||
        lower == 'inactive' ||
        lower == 'urgent' ||
        lower == 'dismissed' ||
        lower == 'lost' ||
        lower == 'not_returned') {
      return (bg: AppTheme.dangerSoft, text: AppTheme.danger);
    }

    // Waiting on someone else.
    if (lower == 'pending' ||
        lower == 'partial' ||
        lower == 'pending_verification' ||
        lower == 'in_progress' ||
        lower == 'degraded' ||
        lower == 'high' ||
        lower == 'sent' ||
        lower == 'expected' ||
        lower == 'open' ||
        lower == 'new' ||
        lower == 'contacted' ||
        lower == 'booked' ||
        lower == 'confirmed' ||
        lower == 'on_leave') {
      return (bg: AppTheme.warningSoft, text: AppTheme.warningText);
    }

    // Everything else (draft, unknown) stays neutral on purpose.
    return (
      bg: Theme.of(context).colorScheme.surfaceContainerHighest,
      text: Theme.of(context).colorScheme.onSurfaceVariant,
    );
  }

  @override
  Widget build(BuildContext context) {
    final colors = _resolveColors(context);
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Container(
          width: 7,
          height: 7,
          decoration: BoxDecoration(color: colors.text, shape: BoxShape.circle),
        ),
        const SizedBox(width: 6),
        Text(
          humanStatusLabel(label),
          style: TextStyle(
            fontSize: 12,
            fontWeight: FontWeight.w700,
            color: Theme.of(context).colorScheme.onSurfaceVariant,
          ),
        ),
      ],
    );
  }
}

class ListCard extends StatelessWidget {
  const ListCard({
    super.key,
    required this.title,
    this.subtitle,
    this.subtitleWidget,
    this.trailing,
    this.onTap,
  });

  final String title;
  final String? subtitle;

  /// Richer content under the title, for rows that need more than one line
  /// (for example the admin's decision note on a leave application).
  final Widget? subtitleWidget;
  final Widget? trailing;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    return Card(
      margin: const EdgeInsets.only(bottom: 10),
      child: ListTile(
        onTap: onTap,
        title: Text(title, style: const TextStyle(fontWeight: FontWeight.w700)),
        subtitle: subtitleWidget ?? (subtitle == null ? null : Text(subtitle!)),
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
    _animation = Tween<double>(begin: 0.62, end: 0.95).animate(
      CurvedAnimation(parent: _controller, curve: Curves.easeInOut),
    );
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final reduceMotion =
        MediaQuery.maybeOf(context)?.disableAnimations ?? false;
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
    final tokens = Theme.of(context).extension<PortalThemeTokens>();
    final baseColor = tokens?.skeleton ??
        Theme.of(context).colorScheme.surfaceContainerHighest;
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
            ? (constraints.maxHeight / estimatedCardHeight)
                .floor()
                .clamp(1, count)
            : count;
        return Column(
          children: List.generate(
            visibleCount,
            (index) => Card(
              margin: const EdgeInsets.only(bottom: 10),
              child: Padding(
                padding:
                    const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
                child: LayoutBuilder(
                  builder: (context, cardConstraints) {
                    final width = cardConstraints.maxWidth;
                    return Column(
                      mainAxisAlignment: height != null
                          ? MainAxisAlignment.center
                          : MainAxisAlignment.start,
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  SkeletonBlock(
                                      width: width * 0.46, height: 15),
                                  const SizedBox(height: 8),
                                  SkeletonBlock(
                                      width: width * 0.68, height: 11),
                                ],
                              ),
                            ),
                            const SizedBox(width: 12),
                            const SkeletonBlock(
                                width: 54, height: 22, borderRadius: 999),
                          ],
                        ),
                        if ((height ?? 80) >= 88) ...[
                          const SizedBox(height: 10),
                          SkeletonBlock(width: width * 0.56, height: 11),
                        ],
                      ],
                    );
                  },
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

/// The headline amount for a dues summary.
///
/// `totalDue` never includes invoices whose balance the server could not
/// compute; the server reports how many there are in
/// `unknownBalanceInvoices`. Print the known money with a short qualifier
/// instead of a confident number that silently leaves that money out. With no
/// such invoice the text is exactly the money, as it always was.
String duesTotalText(num? totalDue, num? unknownBalanceInvoices) {
  final unknown = unknownBalanceInvoices?.toInt() ?? 0;
  if (unknown <= 0) return formatMoney(totalDue);
  final label =
      unknown == 1 ? '1 bill unavailable' : '$unknown bills unavailable';
  final known = totalDue?.toDouble() ?? 0;
  return known > 0 ? '${formatMoney(known)} + $label' : label;
}

/// The balance line for one invoice, from the server-reported `balance`.
///
/// `null` is not zero: it means the server could not compute the balance
/// (typically the invoice total is not known) and the amount is still
/// outstanding. A closed invoice reads as settled; every other unknown reads
/// "balance unavailable" so the portal never asserts a wrong amount.
String invoiceBalanceText(Map<String, dynamic> invoice) {
  final balance = (invoice['balance'] as num?)?.toDouble();
  if (balance == null) {
    final status = (invoice['status']?.toString() ?? '').toLowerCase();
    return status == 'paid' || status == 'cancelled'
        ? 'Fully settled'
        : 'balance unavailable';
  }
  if (balance <= 0.001) return 'Fully settled';
  return '${formatMoney(balance)} due';
}

/// Money line for an invoice row.
///
/// `balance` is computed by the server (total minus settled payments) and is
/// the same number the UPI QR is built from, so it is never derived on the
/// client. When the server does not report a balance the line says so
/// instead of asserting a wrong amount.
String invoiceMoneyLine(Map<String, dynamic> invoice) {
  final month = (invoice['month'] ?? '').toString();
  final total = formatMoney(invoice['totalAmount'] as num?);
  final balanceText = invoiceBalanceText(invoice);

  final String money;
  if (balanceText == 'Fully settled') {
    money = balanceText;
  } else if (balanceText == 'balance unavailable') {
    money = 'Total $total · $balanceText';
  } else {
    money = '$balanceText · total $total';
  }

  return month.isEmpty ? money : '${formatMonthLabel(month)} · $money';
}

Map<String, List<Map<String, dynamic>>> groupAttendanceByMonth(
  List<Map<String, dynamic>> records,
) {
  final map = <String, List<Map<String, dynamic>>>{};
  for (final r in records) {
    final d = r['date']?.toString() ?? '';
    final key = d.length >= 7 ? d.substring(0, 7) : 'unknown';
    map.putIfAbsent(key, () => []).add(r);
  }
  final sortedKeys = map.keys.toList()..sort((a, b) => b.compareTo(a));
  return {for (final k in sortedKeys) k: map[k]!};
}

({Object? checkIn, Object? checkOut}) attendanceDisplayTimes(
  Map<String, dynamic> record,
) {
  final sessions =
      (record['sessions'] as List?)?.whereType<Map>().toList() ?? [];
  Object? firstIn = record['checkIn'] ?? record['checkInTime'];
  Object? lastOut = record['checkOut'] ?? record['checkOutTime'];
  if (sessions.isNotEmpty) {
    firstIn = sessions.first['checkIn'] ?? firstIn;
    for (final session in sessions.reversed) {
      if (session['checkOut'] != null) {
        lastOut = session['checkOut'];
        break;
      }
    }
  }
  return (checkIn: firstIn, checkOut: lastOut);
}

bool attendanceCheckoutIsNextDay(Map<String, dynamic> record) {
  final checkOut = attendanceDisplayTimes(record).checkOut;
  final date = record['date']?.toString();
  if (checkOut == null || date == null || date.length < 10) return false;
  try {
    final pgTime = DateTime.parse(
      checkOut.toString(),
    ).toUtc().add(const Duration(hours: 5, minutes: 30));
    return DateFormat('yyyy-MM-dd')
            .format(pgTime)
            .compareTo(date.substring(0, 10)) >
        0;
  } catch (_) {
    return false;
  }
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
    String? clockText(String input) {
      final hhmm = RegExp(r'^(\d{1,2}):(\d{2})').firstMatch(input);
      if (hhmm == null) return null;
      final h = int.parse(hhmm.group(1)!);
      final m = int.parse(hhmm.group(2)!);
      final now = DateTime.now();
      final dt = DateTime(now.year, now.month, now.day, h, m);
      return DateFormat('hh:mm\u00A0a').format(dt);
    }

    final range = RegExp(
      r'^(\d{1,2}:\d{2}(?::\d{2})?)\s*-\s*(\d{1,2}:\d{2}(?::\d{2})?)$',
    ).firstMatch(str);
    if (!str.contains('T') && range != null) {
      final start = clockText(range.group(1)!);
      final end = clockText(range.group(2)!);
      if (start != null && end != null) return '$start – $end';
    }
    final clock = clockText(str);
    if (!str.contains('T') && clock != null) return clock;
    final d = value is DateTime ? value : DateTime.parse(str);
    // Attendance and rent records are business instants in the PG's Indian
    // operation timezone. IST has no daylight-saving shift, so formatting the
    // UTC instant plus 5h30 keeps the portal truthful even when the browser or
    // test host itself runs in UTC.
    final pgTime = d.toUtc().add(const Duration(hours: 5, minutes: 30));
    return '${DateFormat('hh:mm\u00A0a').format(pgTime)}\u00A0IST';
  } catch (_) {
    return value.toString();
  }
}
