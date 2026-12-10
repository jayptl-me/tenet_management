import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../../core/config/app_features.dart';
import '../../../core/network/api_exception.dart';
import '../../auth/providers/auth_provider.dart';
import '../../shared/widgets/portal_widgets.dart';
import '../data/tenant_repository.dart';
import '../models/models.dart';

class TenantHomeScreen extends ConsumerStatefulWidget {
  const TenantHomeScreen({super.key});

  @override
  ConsumerState<TenantHomeScreen> createState() => _TenantHomeScreenState();
}

class _TenantHomeScreenState extends ConsumerState<TenantHomeScreen> {
  bool _loading = true;
  String? _error;
  List<Invoice> _invoices = [];
  List<Complaint> _complaints = [];
  int _unreadCount = 0;
  TenantProfile? _profile;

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
      Future<TenantProfile?> profileFuture;
      if (tenantId != null && tenantId.isNotEmpty) {
        profileFuture = repo
            .tenantProfile(tenantId)
            .catchError((Object _) => null);
      } else {
        profileFuture = Future<TenantProfile?>.value(null);
      }

      final results = await Future.wait<Object?>([
        repo.myInvoices(),
        repo.myComplaints(),
        repo.unreadNotificationCount().catchError((Object _) => 0),
        profileFuture,
      ]);
      if (!mounted) return;
      setState(() {
        _invoices = (results[0] as List<Invoice>).take(5).toList();
        _complaints = (results[1] as List<Complaint>).take(5).toList();
        _unreadCount = results[2] as int;
        _profile = results[3] as TenantProfile?;
        _loading = false;
      });
    } on Exception catch (e) {
      if (!mounted) return;
      setState(() {
        _error = formatApiError(e);
        _loading = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final user = ref.watch(authProvider).user;
    final features =
        ref.watch(appFeaturesProvider).valueOrNull ?? const AppFeatures();

    return Scaffold(
      appBar: AppBar(
        title: const Text('Home'),
        actions: [
          IconButton(
            tooltip: 'Notifications',
            onPressed: () => context.go('/tenant/notifications'),
            icon: Badge(
              isLabelVisible: _unreadCount > 0,
              label: Text(
                _unreadCount > 99 ? '99+' : '$_unreadCount',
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
                if (_profile != null && _profile!.room != null) ...[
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
                            'Room ${_profile!.room?.roomNumber ?? '--'} · Bed ${_profile!.bedId ?? '--'}',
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
                final id = inv.id;
                return ListCard(
                  title: inv.invoiceNumber,
                  subtitle:
                      '${inv.month} - ${formatMoney(inv.totalAmount)}',
                  trailing:
                      StatusChip(label: inv.status.isEmpty ? '--' : inv.status),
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
                final id = c.id;
                return ListCard(
                  title: c.title,
                  trailing:
                      StatusChip(label: c.status.isEmpty ? '--' : c.status),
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
