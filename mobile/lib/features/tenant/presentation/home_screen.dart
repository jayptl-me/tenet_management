import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/config/app_features.dart';
import '../../auth/providers/auth_provider.dart';
import '../../shared/widgets/portal_widgets.dart';
import '../providers/tenant_providers.dart';

export '../data/tenant_repository.dart' show tenantRepositoryProvider;

class TenantHomeScreen extends ConsumerWidget {
  const TenantHomeScreen({super.key});

  Future<void> _refresh(WidgetRef ref) async {
    await Future.wait([
      ref.read(tenantInvoicesProvider.notifier).refresh(),
      ref.read(tenantComplaintsProvider.notifier).refresh(),
      ref.read(tenantUnreadNotificationsCountProvider.notifier).refresh(),
      ref.read(tenantProfileProvider.notifier).refresh(),
    ]);
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final user = ref.watch(authProvider).user;
    final features =
        ref.watch(appFeaturesProvider).valueOrNull ?? const AppFeatures();
    final invoicesAsync = ref.watch(tenantInvoicesProvider);
    final complaintsAsync = ref.watch(tenantComplaintsProvider);
    final unreadCount =
        ref.watch(tenantUnreadNotificationsCountProvider).valueOrNull ?? 0;
    final profile = ref.watch(tenantProfileProvider).valueOrNull;

    final invoices = (invoicesAsync.valueOrNull ?? const []).take(5).toList();
    final complaints =
        (complaintsAsync.valueOrNull ?? const []).take(5).toList();
    final invoicesLoading =
        invoicesAsync.isLoading && !invoicesAsync.hasValue;
    final complaintsLoading =
        complaintsAsync.isLoading && !complaintsAsync.hasValue;
    final errorObj = invoicesAsync.hasError
        ? invoicesAsync.error
        : (complaintsAsync.hasError ? complaintsAsync.error : null);
    final errorMsg = errorObj?.toString().replaceFirst('Exception: ', '');

    return Scaffold(
      appBar: AppBar(
        title: const Text('Home'),
        actions: [
          IconButton(
            tooltip: 'Notifications',
            onPressed: () => context.push('/tenant/notifications'),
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
            onPressed: () => _refresh(ref),
            icon: const Icon(Icons.refresh),
            tooltip: 'Refresh',
          ),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: () => _refresh(ref),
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
                if (profile != null && profile['room'] != null) ...[
                  const SizedBox(width: 8),
                  InkWell(
                    borderRadius: BorderRadius.circular(20),
                    onTap: () => context.push('/tenant/room'),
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
                            'Room ${(profile['room'] as Map?)?['roomNumber'] ?? '--'} · Bed ${profile['bedId'] ?? '--'}',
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
            if (errorMsg != null) ...[
              ErrorBanner(message: errorMsg),
              const SizedBox(height: 12),
            ],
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
                  onPressed: () => context.push('/tenant/complaints'),
                ),
                ActionChip(
                  avatar: const Icon(Icons.room_service_outlined, size: 16),
                  label: const Text('Services',
                      style: TextStyle(fontWeight: FontWeight.w700)),
                  onPressed: () => context.push('/tenant/services'),
                ),
                ActionChip(
                  avatar: const Icon(Icons.bolt, size: 16),
                  label: const Text('Electricity',
                      style: TextStyle(fontWeight: FontWeight.w700)),
                  onPressed: () => context.push('/tenant/electricity'),
                ),
                if (features.attendanceEnabled)
                  ActionChip(
                    avatar: const Icon(Icons.how_to_reg_outlined, size: 16),
                    label: const Text('Attendance',
                        style: TextStyle(fontWeight: FontWeight.w700)),
                    onPressed: () => context.push('/tenant/attendance'),
                  ),
                ActionChip(
                  avatar: const Icon(Icons.restaurant_outlined, size: 16),
                  label: const Text('Meals',
                      style: TextStyle(fontWeight: FontWeight.w700)),
                  onPressed: () => context.push('/tenant/meals'),
                ),
                if (features.noticeBoardEnabled)
                  ActionChip(
                    avatar: const Icon(Icons.campaign_outlined, size: 16),
                    label: const Text('Notices',
                        style: TextStyle(fontWeight: FontWeight.w700)),
                    onPressed: () => context.push('/tenant/notices'),
                  ),
                if (features.laundryEnabled)
                  ActionChip(
                    avatar: const Icon(Icons.local_laundry_service_outlined, size: 16),
                    label: const Text('Laundry',
                        style: TextStyle(fontWeight: FontWeight.w700)),
                    onPressed: () => context.push('/tenant/laundry'),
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
            if (invoicesLoading)
              const SkeletonList(count: 3)
            else if (invoices.isEmpty)
              const EmptyState(message: 'No invoices yet')
            else
              ...invoices.map((inv) {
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
                      : () => context.push('/tenant/invoices/$id'),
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
                  onPressed: () => context.push('/tenant/complaints'),
                  child: const Text('See all'),
                ),
              ],
            ),
            const SizedBox(height: 8),
            if (complaintsLoading)
              const SkeletonList(count: 2)
            else if (complaints.isEmpty)
              const EmptyState(message: 'No complaints')
            else
              ...complaints.map((c) {
                final id = c['_id']?.toString() ?? c['id']?.toString() ?? '';
                return ListCard(
                  title: c['title']?.toString() ?? 'Complaint',
                  trailing:
                      StatusChip(label: c['status']?.toString() ?? '--'),
                  onTap: id.isEmpty
                      ? () => context.push('/tenant/complaints')
                      : () => context.push('/tenant/complaints/$id'),
                );
              }),
          ],
        ),
      ),
    );
  }
}
