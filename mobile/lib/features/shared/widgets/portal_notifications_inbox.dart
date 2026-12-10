import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/models/user.dart';
import '../../../core/network/api_exception.dart';
import '../../../core/theme/app_theme.dart';
import '../../auth/providers/auth_provider.dart';
import '../providers/portal_alert_stream_provider.dart';
import 'portal_widgets.dart';

typedef NotificationsLoader = Future<List<Map<String, dynamic>>> Function(
  String? userId,
);
typedef NotificationMarkRead = Future<void> Function(String id);
typedef NotificationMarkAllRead = Future<void> Function();

/// Reusable notifications inbox shared by TenantNotificationsScreen and
/// GuardianNotificationsScreen.
class PortalNotificationsInbox extends ConsumerStatefulWidget {
  const PortalNotificationsInbox({
    super.key,
    required this.role,
    required this.loadNotifications,
    required this.markRead,
    required this.markAllRead,
    this.title = 'Notifications',
  });

  final AppRole role;
  final NotificationsLoader loadNotifications;
  final NotificationMarkRead markRead;
  final NotificationMarkAllRead markAllRead;
  final String title;

  @override
  ConsumerState<PortalNotificationsInbox> createState() =>
      _PortalNotificationsInboxState();
}

class _PortalNotificationsInboxState
    extends ConsumerState<PortalNotificationsInbox> {
  List<Map<String, dynamic>> _notifications = [];
  bool _loading = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    Future.microtask(_load);
  }

  String? _notificationId(Map<String, dynamic> n) {
    final raw = n['id'] ?? n['_id'];
    final id = raw?.toString() ?? '';
    return id.isEmpty ? null : id;
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final userId = ref.read(authProvider).user?.id;
      final rows = await widget.loadNotifications(userId);
      if (!mounted) return;
      setState(() {
        _notifications = rows;
        _loading = false;
      });
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() {
        _error = e.message;
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = e.toString().replaceFirst('Exception: ', '');
        _loading = false;
      });
    }
  }

  Future<void> _markRead(String id) async {
    if (id.isEmpty) return;
    try {
      await widget.markRead(id);
      if (!mounted) return;
      setState(() {
        _notifications = _notifications.map((n) {
          if (_notificationId(n) == id) {
            return {...n, 'isRead': true};
          }
          return n;
        }).toList();
      });
      ref.read(portalAlertStreamProvider.notifier).decrementUnread();
    } catch (_) {
      // best-effort
    }
  }

  Future<void> _markAllRead() async {
    try {
      await widget.markAllRead();
      if (!mounted) return;
      setState(() {
        _notifications =
            _notifications.map((n) => {...n, 'isRead': true}).toList();
      });
      ref.read(portalAlertStreamProvider.notifier).clearUnread();
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('All notifications marked as read')),
      );
    } catch (_) {
      // best-effort
    }
  }

  void _showNotificationDialog(Map<String, dynamic> n) {
    final title = n['title']?.toString() ?? 'Notification';
    final body = n['body']?.toString() ?? '';
    final isEmergency = n['type'] == 'emergency';
    final dateStr = formatDate(n['createdAt'] ?? n['sentAt']);

    showDialog(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Row(
          children: [
            if (isEmergency) ...[
              const Icon(Icons.warning_amber_rounded, color: AppTheme.danger),
              const SizedBox(width: 8),
            ],
            Expanded(
              child: Text(
                title,
                style:
                    const TextStyle(fontSize: 18, fontWeight: FontWeight.bold),
              ),
            ),
          ],
        ),
        content: SingleChildScrollView(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            mainAxisSize: MainAxisSize.min,
            children: [
              Text(
                dateStr,
                style: TextStyle(
                  fontSize: 12,
                  color: Theme.of(context).colorScheme.onSurfaceVariant,
                ),
              ),
              const SizedBox(height: 12),
              SelectableText(
                body,
                style: const TextStyle(fontSize: 14, height: 1.5),
              ),
            ],
          ),
        ),
        actions: [
          if (body.isNotEmpty)
            TextButton.icon(
              onPressed: () {
                Clipboard.setData(ClipboardData(text: '$title\n\n$body'));
                ScaffoldMessenger.of(context).showSnackBar(
                  const SnackBar(
                    content: Text('Notification copied to clipboard'),
                  ),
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

  Future<void> _handleTap(Map<String, dynamic> n) async {
    final id = _notificationId(n);
    if (id != null && n['isRead'] != true) {
      await _markRead(id);
    }

    if (!mounted) return;

    final type = n['type']?.toString();
    final rawData = n['data'];
    final data = rawData is Map ? Map<String, dynamic>.from(rawData) : null;

    if (widget.role == AppRole.guardian) {
      if (type == 'emergency') {
        _showNotificationDialog(n);
      } else if (type == 'attendance_anomaly') {
        context.go('/guardian/attendance');
      } else if (type == 'announcement') {
        context.go('/guardian/notices');
      } else if (type == 'payment_reminder') {
        context.go('/guardian');
      } else {
        _showNotificationDialog(n);
      }
      return;
    }

    final invoiceId = data?['invoiceId']?.toString();
    final complaintId = data?['complaintId']?.toString();

    if (type == 'emergency') {
      _showNotificationDialog(n);
    } else if (type == 'payment_reminder' &&
        invoiceId != null &&
        invoiceId.isNotEmpty) {
      context.go('/tenant/invoices/$invoiceId');
    } else if (type == 'payment_verified') {
      context.go('/tenant/payments');
    } else if (type == 'complaint_update' &&
        complaintId != null &&
        complaintId.isNotEmpty) {
      context.go('/tenant/complaints/$complaintId');
    } else if (type == 'electricity_bill') {
      context.go('/tenant/electricity');
    } else if (type == 'announcement') {
      context.go('/tenant/notices');
    } else if (type == 'service_update') {
      context.go('/tenant/services');
    } else if (type == 'meal_feedback') {
      context.go('/tenant/meals');
    } else if (type == 'welcome') {
      context.go('/tenant/profile');
    } else {
      _showNotificationDialog(n);
    }
  }

  @override
  Widget build(BuildContext context) {
    final cs = Theme.of(context).colorScheme;
    final hasUnread = _notifications.any((n) => n['isRead'] != true);

    return Scaffold(
      appBar: AppBar(
        title: Text(widget.title),
        actions: [
          if (hasUnread)
            TextButton(
              onPressed: _markAllRead,
              child: const Text('Mark all read'),
            ),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: _load,
        child: _loading
            ? const SkeletonList(cardCount: 5, height: 72)
            : ListView(
                padding: const EdgeInsets.all(16),
                children: [
                  if (_error != null) ...[
                    ErrorBanner(message: _error!),
                    const SizedBox(height: 12),
                  ],
                  if (_notifications.isEmpty)
                    const EmptyState(
                      message: 'No notifications',
                      icon: Icons.notifications_none,
                    )
                  else
                    ..._notifications.map((n) {
                      final isRead = n['isRead'] == true;
                      final isEmergency = n['type'] == 'emergency';
                      final isAnomaly = n['type'] == 'attendance_anomaly';

                      return Card(
                        margin: const EdgeInsets.only(bottom: 10),
                        color: isEmergency
                            ? AppTheme.danger.withValues(alpha: 0.04)
                            : isAnomaly
                                ? AppTheme.warningSoft.withValues(alpha: 0.45)
                                : null,
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(12),
                          side: BorderSide(
                            color: isEmergency
                                ? AppTheme.danger
                                : isAnomaly
                                    ? AppTheme.warning
                                    : cs.outlineVariant,
                            width: isEmergency || isAnomaly ? 1.5 : 0.5,
                          ),
                        ),
                        child: ListTile(
                          onTap: () => _handleTap(n),
                          trailing: const Icon(
                            Icons.chevron_right,
                            size: 18,
                            color: AppTheme.muted,
                          ),
                          title: Row(
                            children: [
                              if (!isRead)
                                Container(
                                  width: 8,
                                  height: 8,
                                  decoration: BoxDecoration(
                                    color: isEmergency
                                        ? AppTheme.danger
                                        : isAnomaly
                                            ? AppTheme.warning
                                            : cs.primary,
                                    shape: BoxShape.circle,
                                  ),
                                ),
                              if (!isRead) const SizedBox(width: 8),
                              if (isEmergency) ...[
                                Container(
                                  margin: const EdgeInsets.only(right: 6),
                                  padding: const EdgeInsets.symmetric(
                                    horizontal: 5,
                                    vertical: 1.5,
                                  ),
                                  decoration: BoxDecoration(
                                    color: AppTheme.danger,
                                    borderRadius: BorderRadius.circular(4),
                                  ),
                                  child: const Text(
                                    'ALERT',
                                    style: TextStyle(
                                      color: Colors.white,
                                      fontSize: 9,
                                      fontWeight: FontWeight.bold,
                                    ),
                                  ),
                                ),
                              ] else if (isAnomaly) ...[
                                Container(
                                  margin: const EdgeInsets.only(right: 6),
                                  padding: const EdgeInsets.symmetric(
                                    horizontal: 5,
                                    vertical: 1.5,
                                  ),
                                  decoration: BoxDecoration(
                                    color: AppTheme.warning,
                                    borderRadius: BorderRadius.circular(4),
                                  ),
                                  child: const Text(
                                    'ATTENDANCE',
                                    style: TextStyle(
                                      color: Colors.white,
                                      fontSize: 9,
                                      fontWeight: FontWeight.bold,
                                    ),
                                  ),
                                ),
                              ],
                              Expanded(
                                child: Text(
                                  n['title']?.toString() ?? '--',
                                  style: TextStyle(
                                    fontWeight: isRead
                                        ? FontWeight.w600
                                        : FontWeight.w800,
                                    color: isEmergency ? AppTheme.danger : null,
                                  ),
                                ),
                              ),
                            ],
                          ),
                          subtitle: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              if (n['body'] != null)
                                Padding(
                                  padding: const EdgeInsets.only(top: 4),
                                  child: Text(
                                    n['body'].toString(),
                                    maxLines: 2,
                                    overflow: TextOverflow.ellipsis,
                                  ),
                                ),
                              const SizedBox(height: 4),
                              Text(
                                formatDate(n['createdAt'] ?? n['sentAt']),
                                style: TextStyle(
                                  fontSize: 12,
                                  color: cs.onSurfaceVariant,
                                ),
                              ),
                            ],
                          ),
                        ),
                      );
                    }),
                ],
              ),
      ),
    );
  }
}
