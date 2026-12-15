import 'package:material_ui/material_ui.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/network/api_exception.dart';
import '../../../core/theme/app_theme.dart';
import '../../auth/providers/auth_provider.dart';
import '../../shared/widgets/pagination_footer.dart';
import '../../shared/widgets/portal_widgets.dart';
import 'home_screen.dart';
import '../../../core/utils/user_error_message.dart';
import '../../../core/widgets/toast.dart';

class TenantNotificationsScreen extends ConsumerStatefulWidget {
  const TenantNotificationsScreen({super.key});

  @override
  ConsumerState<TenantNotificationsScreen> createState() =>
      _TenantNotificationsScreenState();
}

class _TenantNotificationsScreenState
    extends ConsumerState<TenantNotificationsScreen> {
  PaginatedListState<Map<String, dynamic>> _pageState =
      const PaginatedListState.initial();
  bool _loading = true;
  String? _error;
  int _loadGeneration = 0;

  List<Map<String, dynamic>> get _notifications => _pageState.items;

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
    final generation = ++_loadGeneration;
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final userId = ref.read(authProvider).user?.id;
      final response = await ref
          .read(tenantRepositoryProvider)
          .myNotifications(userId: userId, page: 1);
      if (!mounted || generation != _loadGeneration) return;
      setState(() {
        _pageState = _pageState.withFirstPage(response);
        _loading = false;
      });
    } on ApiException catch (e) {
      if (!mounted || generation != _loadGeneration) return;
      setState(() {
        _error = e.message;
        _loading = false;
      });
    } catch (e) {
      if (!mounted || generation != _loadGeneration) return;
      setState(() {
        _error = userErrorMessage(e);
        _loading = false;
      });
    }
  }

  Future<void> _loadMore() async {
    if (_loading || _pageState.isLoadingMore || !_pageState.hasMore) return;
    final generation = _loadGeneration;
    final nextPage = _pageState.nextPage;
    setState(() {
      _pageState = _pageState.startingLoadMore();
    });
    try {
      final userId = ref.read(authProvider).user?.id;
      final response = await ref
          .read(tenantRepositoryProvider)
          .myNotifications(userId: userId, page: nextPage);
      if (!mounted || generation != _loadGeneration) return;
      setState(() {
        _pageState = _pageState.withAppendedPage(response);
      });
    } on ApiException catch (e) {
      if (!mounted || generation != _loadGeneration) return;
      setState(() {
        _pageState = _pageState.withLoadMoreError(e.message);
      });
    } catch (e) {
      if (!mounted || generation != _loadGeneration) return;
      setState(() {
        _pageState = _pageState.withLoadMoreError(userErrorMessage(e));
      });
    }
  }

  Future<void> _markRead(String id) async {
    if (id.isEmpty) return;
    try {
      await ref.read(tenantRepositoryProvider).markNotificationRead(id);
      // Optimistic: keep history row, mark read locally (F1/F2)
      if (!mounted) return;
      setState(() {
        _pageState = _pageState.mapItems((n) {
          if (_notificationId(n) == id) {
            return {...n, 'isRead': true};
          }
          return n;
        });
      });
    } catch (_) {
      if (mounted) {
        setState(() => _error = 'Unable to mark notification read');
        Toast.show(
          context,
          'Unable to mark notification read',
          type: ToastType.error,
        );
      }
    }
  }

  Future<void> _markAllRead() async {
    try {
      await ref.read(tenantRepositoryProvider).markAllNotificationsRead();
      if (!mounted) return;
      setState(() {
        _pageState = _pageState.mapItems((n) => {...n, 'isRead': true});
      });
      Toast.show(
        context,
        'All notifications marked as read',
        type: ToastType.success,
      );
    } catch (_) {
      if (mounted) {
        Toast.show(
          context,
          'Unable to mark all notifications read',
          type: ToastType.error,
        );
      }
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
                Toast.show(
                  context,
                  'Notification copied to clipboard',
                  type: ToastType.success,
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
      context.push('/tenant/complaints/$complaintId');
    } else if (type == 'electricity_bill') {
      context.push('/tenant/electricity');
    } else if (type == 'announcement') {
      context.push('/tenant/notices');
    } else if (type == 'service_update') {
      context.push('/tenant/services');
    } else if (type == 'meal_feedback') {
      context.push('/tenant/meals');
    } else if (type == 'welcome') {
      context.push('/tenant/profile');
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
        leading: const TenantBackButton(),
        title: const Text('Notifications'),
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
                    ErrorBanner(message: _error!, onRetry: _load),
                    const SizedBox(height: 12),
                  ],
                  if (_notifications.isEmpty && _error == null)
                    const EmptyState(
                      message: 'No notifications',
                      hint: 'Updates about your stay, payments and requests '
                          'will arrive here. No action needed.',
                      icon: Icons.notifications_none,
                    )
                  else
                    ..._notifications.map((n) {
                      final isRead = n['isRead'] == true;
                      final isEmergency = n['type'] == 'emergency';

                      return Card(
                        margin: const EdgeInsets.only(bottom: 10),
                        color: isEmergency
                            ? AppTheme.danger.withValues(alpha: 0.04)
                            : null,
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(12),
                          side: BorderSide(
                            color: isEmergency
                                ? AppTheme.danger
                                : cs.outlineVariant,
                            width: isEmergency ? 1.5 : 0.5,
                          ),
                        ),
                        child: ListTile(
                          onTap: () => _handleTap(n),
                          trailing: Icon(
                            Icons.chevron_right,
                            size: 18,
                            color: AppTheme.mutedFor(context),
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
                                        : cs.primary,
                                    shape: BoxShape.circle,
                                  ),
                                ),
                              if (!isRead) const SizedBox(width: 8),
                              if (isEmergency) ...[
                                Container(
                                  margin: const EdgeInsets.only(right: 6),
                                  padding: const EdgeInsets.symmetric(
                                      horizontal: 5, vertical: 1.5),
                                  decoration: BoxDecoration(
                                    color: AppTheme.danger,
                                    borderRadius: BorderRadius.circular(4),
                                  ),
                                  child: Text(
                                    'ALERT',
                                    style: TextStyle(
                                      color:
                                          Theme.of(context).colorScheme.onError,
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
                  if (_notifications.isNotEmpty)
                    PaginationFooter(
                      loadedCount: _pageState.loadedCount,
                      totalCount: _pageState.totalCount,
                      hasMore: _pageState.hasMore,
                      isLoadingMore: _pageState.isLoadingMore,
                      error: _pageState.loadMoreError,
                      onLoadMore: _loadMore,
                    ),
                ],
              ),
      ),
    );
  }
}
