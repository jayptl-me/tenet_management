import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/theme/app_theme.dart';
import '../models/portal_alert.dart';
import '../providers/portal_alert_stream_provider.dart';
import 'portal_widgets.dart';

/// Compact live SSE connection status chip for portal AppBars.
class LiveConnectionChip extends StatelessWidget {
  const LiveConnectionChip({super.key, required this.status});

  final PortalStreamStatus status;

  @override
  Widget build(BuildContext context) {
    if (status == PortalStreamStatus.disconnected) {
      return const SizedBox.shrink();
    }

    final isLive = status == PortalStreamStatus.live;
    final bgColor = isLive
        ? const Color(0xFFDCFCE7)
        : Theme.of(context).colorScheme.surfaceContainerHighest;
    final dotColor = isLive ? const Color(0xFF15803D) : AppTheme.muted;
    final textColor = isLive ? const Color(0xFF166534) : AppTheme.muted;
    final label = isLive ? 'Live' : 'Sync';

    return Container(
      margin: const EdgeInsets.symmetric(vertical: 12, horizontal: 4),
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
      decoration: BoxDecoration(
        color: bgColor,
        borderRadius: BorderRadius.circular(999),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(
            width: 7,
            height: 7,
            decoration: BoxDecoration(
              color: dotColor,
              shape: BoxShape.circle,
            ),
          ),
          const SizedBox(width: 6),
          Text(
            label,
            style: TextStyle(
              fontSize: 11,
              fontWeight: FontWeight.w700,
              color: textColor,
              letterSpacing: 0.2,
            ),
          ),
        ],
      ),
    );
  }
}

/// Dismissible proactive alert banner stack rendered at the top of portal home screens.
class PortalAlertBannerStack extends ConsumerWidget {
  const PortalAlertBannerStack({super.key});

  Future<void> _handleAlertTap(
    BuildContext context,
    WidgetRef ref,
    PortalAlert alert,
  ) async {
    if (alert.category == 'emergency') {
      if (alert.notificationId != null && alert.notificationId!.isNotEmpty) {
        await ref
            .read(portalAlertStreamProvider.notifier)
            .markAlertNotificationRead(alert.notificationId!);
      }
      if (!context.mounted) return;
      await _showEmergencyDialog(context, alert);
      return;
    }

    if (alert.targetRoute.isNotEmpty) {
      context.go(alert.targetRoute);
    }
  }

  Future<void> _showEmergencyDialog(
    BuildContext context,
    PortalAlert alert,
  ) async {
    await showDialog<void>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Row(
          children: [
            const Icon(Icons.warning_amber_rounded, color: AppTheme.danger),
            const SizedBox(width: 8),
            Expanded(
              child: Text(
                alert.title,
                style: const TextStyle(
                  fontSize: 18,
                  fontWeight: FontWeight.w800,
                ),
              ),
            ),
          ],
        ),
        content: SingleChildScrollView(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            mainAxisSize: MainAxisSize.min,
            children: [
              if (alert.createdAt.isNotEmpty) ...[
                Text(
                  formatDate(alert.createdAt),
                  style: TextStyle(
                    fontSize: 12,
                    color: Theme.of(context).colorScheme.onSurfaceVariant,
                  ),
                ),
                const SizedBox(height: 12),
              ],
              SelectableText(
                alert.body,
                style: const TextStyle(fontSize: 14, height: 1.5),
              ),
            ],
          ),
        ),
        actions: [
          if (alert.body.isNotEmpty)
            TextButton.icon(
              onPressed: () {
                Clipboard.setData(
                  ClipboardData(text: '${alert.title}\n\n${alert.body}'),
                );
                ScaffoldMessenger.of(context).showSnackBar(
                  const SnackBar(content: Text('Alert copied to clipboard')),
                );
              },
              icon: const Icon(Icons.copy, size: 16),
              label: const Text('Copy'),
            ),
          FilledButton(
            onPressed: () => Navigator.pop(ctx),
            child: const Text('Close'),
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final alerts = ref.watch(
      portalAlertStreamProvider.select((s) => s.visibleAlerts),
    );
    if (alerts.isEmpty) return const SizedBox.shrink();

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        for (final alert in alerts) ...[
          _PortalAlertCard(
            alert: alert,
            onAction: () => _handleAlertTap(context, ref, alert),
            onDismiss: () => ref
                .read(portalAlertStreamProvider.notifier)
                .dismissAlert(alert.id),
          ),
          const SizedBox(height: 10),
        ],
      ],
    );
  }
}

class _PortalAlertCard extends StatelessWidget {
  const _PortalAlertCard({
    required this.alert,
    required this.onAction,
    required this.onDismiss,
  });

  final PortalAlert alert;
  final VoidCallback onAction;
  final VoidCallback onDismiss;

  @override
  Widget build(BuildContext context) {
    if (alert.isCritical) {
      return _buildCriticalCard(context);
    }
    return _buildWarningCard(context);
  }

  Widget _buildCriticalCard(BuildContext context) {
    return Material(
      color: AppTheme.dangerSoft,
      borderRadius: BorderRadius.circular(14),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onAction,
        child: Container(
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(14),
            border: Border.all(
              color: AppTheme.danger.withValues(alpha: 0.25),
            ),
          ),
          child: IntrinsicHeight(
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Container(width: 4, color: AppTheme.danger),
                Expanded(
                  child: Padding(
                    padding: const EdgeInsets.fromLTRB(14, 12, 8, 12),
                    child: Row(
                      crossAxisAlignment: CrossAxisAlignment.center,
                      children: [
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              const Text(
                                'URGENT',
                                style: TextStyle(
                                  fontSize: 11,
                                  fontWeight: FontWeight.w800,
                                  color: AppTheme.danger,
                                  letterSpacing: 0.8,
                                ),
                              ),
                              const SizedBox(height: 3),
                              Text(
                                alert.title,
                                style: const TextStyle(
                                  fontSize: 15,
                                  fontWeight: FontWeight.w800,
                                  color: AppTheme.dangerText,
                                ),
                              ),
                              if (alert.body.isNotEmpty) ...[
                                const SizedBox(height: 3),
                                Text(
                                  alert.body,
                                  maxLines: 3,
                                  overflow: TextOverflow.ellipsis,
                                  style: TextStyle(
                                    fontSize: 13,
                                    color: AppTheme.dangerText
                                        .withValues(alpha: 0.85),
                                  ),
                                ),
                              ],
                            ],
                          ),
                        ),
                        const SizedBox(width: 6),
                        TextButton(
                          onPressed: onAction,
                          style: TextButton.styleFrom(
                            foregroundColor: AppTheme.danger,
                            padding: const EdgeInsets.symmetric(
                              horizontal: 10,
                              vertical: 8,
                            ),
                            minimumSize: Size.zero,
                            tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                          ),
                          child: Text(
                            alert.actionLabel,
                            style: const TextStyle(
                              fontWeight: FontWeight.w700,
                              fontSize: 13,
                            ),
                          ),
                        ),
                        IconButton(
                          onPressed: onDismiss,
                          tooltip: 'Dismiss alert',
                          icon: Icon(
                            Icons.close,
                            size: 18,
                            color: AppTheme.dangerText.withValues(alpha: 0.7),
                          ),
                          visualDensity: VisualDensity.compact,
                        ),
                      ],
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

  Widget _buildWarningCard(BuildContext context) {
    const bgColor = Color(0xFFFFF1E8);
    const borderColor = Color(0xFFF5C9B0);
    const iconBg = Color(0xFFFADDD0);
    const titleColor = Color(0xFF431407);
    const bodyColor = Color(0xFF7C2D12);

    return Material(
      color: bgColor,
      borderRadius: BorderRadius.circular(14),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onAction,
        child: Container(
          padding: const EdgeInsets.fromLTRB(14, 12, 8, 12),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(14),
            border: Border.all(color: borderColor),
          ),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.center,
            children: [
              Container(
                width: 36,
                height: 36,
                decoration: BoxDecoration(
                  color: iconBg,
                  borderRadius: BorderRadius.circular(10),
                ),
                child: const Icon(
                  Icons.warning_amber_rounded,
                  size: 20,
                  color: AppTheme.warningText,
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Text(
                      alert.title,
                      style: const TextStyle(
                        fontSize: 15,
                        fontWeight: FontWeight.w800,
                        color: titleColor,
                      ),
                    ),
                    if (alert.body.isNotEmpty) ...[
                      const SizedBox(height: 3),
                      Text(
                        alert.body,
                        maxLines: 3,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          fontSize: 13,
                          color: bodyColor,
                        ),
                      ),
                    ],
                  ],
                ),
              ),
              const SizedBox(width: 8),
              FilledButton(
                onPressed: onAction,
                style: FilledButton.styleFrom(
                  backgroundColor: AppTheme.brand,
                  foregroundColor: Colors.white,
                  minimumSize: const Size(0, 36),
                  padding: const EdgeInsets.symmetric(
                    horizontal: 12,
                    vertical: 8,
                  ),
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(10),
                  ),
                ),
                child: Text(
                  alert.actionLabel,
                  style: const TextStyle(
                    fontWeight: FontWeight.w700,
                    fontSize: 13,
                  ),
                ),
              ),
              IconButton(
                onPressed: onDismiss,
                tooltip: 'Dismiss alert',
                icon: Icon(
                  Icons.close,
                  size: 18,
                  color: bodyColor.withValues(alpha: 0.7),
                ),
                visualDensity: VisualDensity.compact,
              ),
            ],
          ),
        ),
      ),
    );
  }
}
