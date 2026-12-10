import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/config/app_features.dart';
import '../../auth/providers/auth_provider.dart';
import '../../shared/providers/portal_alert_stream_provider.dart';
import '../../shared/widgets/portal_alert_banners.dart';
import '../../shared/widgets/portal_widgets.dart';
import '../data/tenant_repository.dart';

export '../data/tenant_repository.dart' show tenantRepositoryProvider;

class TenantHomeScreen extends ConsumerStatefulWidget {
  const TenantHomeScreen({super.key});

  @override
  ConsumerState<TenantHomeScreen> createState() => _TenantHomeScreenState();
}

class _TenantHomeScreenState extends ConsumerState<TenantHomeScreen> {
  bool _loading = true;
  String? _error;
  List<Map<String, dynamic>> _invoices = [];
  List<Map<String, dynamic>> _complaints = [];
  Map<String, dynamic>? _profile;

  @override
  void initState() {
    super.initState();
    Future.microtask(_load);
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final repo = ref.read(tenantRepositoryProvider);
      final tenantId = await ref.read(authProvider.notifier).ensureTenantId();
      Future<Map<String, dynamic>?> profileFuture;
      if (tenantId != null && tenantId.isNotEmpty) {
        profileFuture = repo.tenantProfile(tenantId).catchError((_) => null);
      } else {
        profileFuture = Future.value(null);
      }

      final results = await Future.wait([
        repo.myInvoices(),
        repo.myComplaints(),
        profileFuture,
        ref.read(portalAlertStreamProvider.notifier).refresh(),
      ]);
      if (!mounted) return;
      setState(() {
        _invoices = (results[0] as List<Map<String, dynamic>>).take(5).toList();
        _complaints =
            (results[1] as List<Map<String, dynamic>>).take(5).toList();
        _profile = results[2] as Map<String, dynamic>?;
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

  @override
  Widget build(BuildContext context) {
    final user = ref.watch(authProvider).user;
    final features =
        ref.watch(appFeaturesProvider).valueOrNull ?? const AppFeatures();
    final alertState = ref.watch(portalAlertStreamProvider);
    final unreadCount = alertState.unreadCount;

    return Scaffold(
      appBar: AppBar(
        title: const Text('Home'),
        actions: [
          LiveConnectionChip(status: alertState.status),
          IconButton(
            tooltip: 'Notifications',
            onPressed: () => context.go('/tenant/notifications'),
            icon: Badge(
              isLabelVisible: unreadCount > 0,
              label: Text(
                unreadCount > 99 ? '99+' : '$unreadCount',
                style: const TextStyle(fontSize: 10),
              ),
              child: const Icon(Icons.notifications_outlined),
            ),
          ),
          IconButton(
            onPressed: _load,
            icon: const Icon(Icons.refresh),
            tooltip: 'Refresh',
          ),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: _load,
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'Welcome${user != null ? ', ${user.name}' : ''}',
                        style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                              fontWeight: FontWeight.w800,
                            ),
                      ),
                      const SizedBox(height: 4),
                      Text(
                        'Invoices, payments, visitors, and more.',
                        style: TextStyle(
                          color: Theme.of(context).colorScheme.onSurfaceVariant,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ],
                  ),
                ),
                if (_profile != null && _profile!['room'] != null) ...[
                  const SizedBox(width: 8),
                  InkWell(
                    borderRadius: BorderRadius.circular(20),
                    onTap: () => context.go('/tenant/room'),
                    child: Container(
                      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                      decoration: BoxDecoration(
                        color: Theme.of(context).colorScheme.primaryContainer,
                        borderRadius: BorderRadius.circular(20),
                        border: Border.all(
                          color: Theme.of(context)
                              .colorScheme
                              .primary
                              .withValues(alpha: 0.2),
                        ),
                      ),
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Icon(
                            Icons.bed_outlined,
                            size: 16,
                            color: Theme.of(context).colorScheme.onPrimaryContainer,
                          ),
                          const SizedBox(width: 6),
                          Text(
                            'Room ${(_profile!['room'] as Map?)?['roomNumber'] ?? '--'} · Bed ${_profile!['bedId'] ?? '--'}',
                            style: TextStyle(
                              fontSize: 12,
                              fontWeight: FontWeight.w700,
                              color: Theme.of(context).colorScheme.onPrimaryContainer,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ],
              ],
            ),
            const SizedBox(height: 16),
            if (_error != null) ...[
              ErrorBanner(message: _error!),
              const SizedBox(height: 12),
            ],
            const PortalAlertBannerStack(),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                ActionChip(
                  label: const Text('Invoices',
                      style: TextStyle(fontWeight: FontWeight.w700)),
                  onPressed: () => context.go('/tenant/invoices'),
                ),
                ActionChip(
                  label: const Text('Pay / UTR',
                      style: TextStyle(fontWeight: FontWeight.w700)),
                  onPressed: () => context.go('/tenant/payments'),
                ),
                ActionChip(
                  label: const Text('Visitors',
                      style: TextStyle(fontWeight: FontWeight.w700)),
                  onPressed: () => context.go('/tenant/visitors'),
                ),
                ActionChip(
                  label: const Text('Complaints',
                      style: TextStyle(fontWeight: FontWeight.w700)),
                  onPressed: () => context.go('/tenant/complaints'),
                ),
                ActionChip(
                  avatar: const Icon(Icons.room_service_outlined, size: 16),
                  label: const Text('Services',
                      style: TextStyle(fontWeight: FontWeight.w700)),
                  onPressed: () => context.go('/tenant/services'),
                ),
                ActionChip(
                  avatar: const Icon(Icons.bolt, size: 16),
                  label: const Text('Electricity',
                      style: TextStyle(fontWeight: FontWeight.w700)),
                  onPressed: () => context.go('/tenant/electricity'),
                ),
                if (features.attendanceEnabled)
                  ActionChip(
                    avatar: const Icon(Icons.how_to_reg_outlined, size: 16),
                    label: const Text('Attendance',
                        style: TextStyle(fontWeight: FontWeight.w700)),
                    onPressed: () => context.go('/tenant/attendance'),
                  ),
                ActionChip(
                  avatar: const Icon(Icons.restaurant_outlined, size: 16),
                  label: const Text('Meals',
                      style: TextStyle(fontWeight: FontWeight.w700)),
                  onPressed: () => context.go('/tenant/meals'),
                ),
                if (features.noticeBoardEnabled)
                  ActionChip(
                    avatar: const Icon(Icons.campaign_outlined, size: 16),
                    label: const Text('Notices',
                        style: TextStyle(fontWeight: FontWeight.w700)),
                    onPressed: () => context.go('/tenant/notices'),
                  ),
                if (features.laundryEnabled)
                  ActionChip(
                    avatar: const Icon(Icons.local_laundry_service_outlined, size: 16),
                    label: const Text('Laundry',
                        style: TextStyle(fontWeight: FontWeight.w700)),
                    onPressed: () => context.go('/tenant/laundry'),
                  ),
              ],
            ),
            const SizedBox(height: 24),
            Row(
              children: [
                Expanded(
                  child: Text(
                    'Recent invoices',
                    style: Theme.of(context)
                        .textTheme
                        .titleMedium
                        ?.copyWith(fontWeight: FontWeight.w800),
                  ),
                ),
                TextButton(
                  onPressed: () => context.go('/tenant/invoices'),
                  child: const Text('See all'),
                ),
              ],
            ),
            const SizedBox(height: 8),
            if (_loading)
              const SkeletonList(count: 3)
            else if (_invoices.isEmpty)
              const EmptyState(message: 'No invoices yet')
            else
              ..._invoices.map((inv) {
                final id =
                    inv['_id']?.toString() ?? inv['id']?.toString() ?? '';
                return ListCard(
                  title: inv['invoiceNumber']?.toString() ??
                      inv['_id']?.toString() ??
                      'Invoice',
                  subtitle:
                      '${inv['month'] ?? ''} · ${formatMoney(inv['totalAmount'] as num?)}',
                  trailing:
                      StatusChip(label: inv['status']?.toString() ?? '--'),
                  onTap: id.isEmpty
                      ? () => context.go('/tenant/invoices')
                      : () => context.go('/tenant/invoices/$id'),
                );
              }),
            const SizedBox(height: 16),
            Row(
              children: [
                Expanded(
                  child: Text(
                    'Complaints',
                    style: Theme.of(context)
                        .textTheme
                        .titleMedium
                        ?.copyWith(fontWeight: FontWeight.w800),
                  ),
                ),
                TextButton(
                  onPressed: () => context.go('/tenant/complaints'),
                  child: const Text('See all'),
                ),
              ],
            ),
            const SizedBox(height: 8),
            if (_loading)
              const SkeletonList(count: 2)
            else if (_complaints.isEmpty)
              const EmptyState(message: 'No complaints')
            else
              ..._complaints.map((c) {
                final id = c['_id']?.toString() ?? c['id']?.toString() ?? '';
                return ListCard(
                  title: c['title']?.toString() ?? 'Complaint',
                  trailing:
                      StatusChip(label: c['status']?.toString() ?? '--'),
                  onTap: id.isEmpty
                      ? () => context.go('/tenant/complaints')
                      : () => context.go('/tenant/complaints/$id'),
                );
              }),
          ],
        ),
      ),
    );
  }
}
