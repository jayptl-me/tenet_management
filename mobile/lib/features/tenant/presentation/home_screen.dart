import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/config/app_features.dart';
import '../../../core/theme/app_theme.dart';
import '../../auth/providers/auth_provider.dart';
import '../../shared/widgets/portal_widgets.dart';
import '../data/tenant_repository.dart';
import '../providers/tenant_context_provider.dart';
import '../../../core/utils/user_error_message.dart';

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
  int _unreadCount = 0;
  Map<String, dynamic>? _profile;
  Map<String, dynamic>? _todayMenu;
  List<Map<String, dynamic>> _laundrySlots = [];
  List<Map<String, dynamic>> _todayAttendance = [];

  // Outstanding dues come from their own endpoint and are loaded separately,
  // so a dues failure never blanks the rest of the home screen.
  Map<String, dynamic>? _dues;
  String? _duesError;
  bool _duesLoading = true;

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

    // Launch dues in parallel with the rest of the home screen while keeping
    // its loading/error state isolated inside _loadDues().
    final duesFuture = _loadDues();

    try {
      final repo = ref.read(tenantRepositoryProvider);
      final features =
          ref.read(appFeaturesProvider).valueOrNull ?? const AppFeatures();
      final tenantId = await ref.read(authProvider.notifier).ensureTenantId();
      Future<Map<String, dynamic>?> profileFuture;
      if (tenantId != null && tenantId.isNotEmpty) {
        profileFuture = repo.tenantProfile(tenantId).catchError((_) => null);
      } else {
        profileFuture = Future.value(null);
      }

      final today = DateTime.now();
      final todayKey =
          '${today.year.toString().padLeft(4, '0')}-${today.month.toString().padLeft(2, '0')}-${today.day.toString().padLeft(2, '0')}';
      final results = await Future.wait([
        repo.myInvoices(limit: 5),
        repo.myComplaints(limit: 5),
        repo.unreadNotificationCount().catchError((_) => 0),
        profileFuture,
        features.messEnabled
            ? repo.todayMenu().catchError((_) => null)
            : Future<Map<String, dynamic>?>.value(null),
        features.laundryEnabled
            ? repo
                .laundrySlots(slotDate: todayKey, limit: 5)
                .catchError((_) => <Map<String, dynamic>>[])
            : Future<List<Map<String, dynamic>>>.value(
                const <Map<String, dynamic>>[],
              ),
        features.attendanceEnabled
            ? repo
                .myAttendance(fromDate: todayKey, toDate: todayKey, limit: 5)
                .catchError((_) => <Map<String, dynamic>>[])
            : Future<List<Map<String, dynamic>>>.value(
                const <Map<String, dynamic>>[],
              ),
      ]);
      if (!mounted) return;
      final profile = results[3] as Map<String, dynamic>?;
      if (tenantId != null && tenantId.isNotEmpty && profile != null) {
        ref
            .read(tenantContextProvider.notifier)
            .cacheFromProfile(tenantId, profile);
      }
      setState(() {
        _invoices = (results[0] as List<Map<String, dynamic>>).take(5).toList();
        _complaints =
            (results[1] as List<Map<String, dynamic>>).take(5).toList();
        _unreadCount = results[2] as int;
        _profile = profile;
        _todayMenu = results[4] as Map<String, dynamic>?;
        _laundrySlots = (results[5] as List<Map<String, dynamic>>)
            .where((slot) => slot['slotDate']?.toString() == todayKey)
            .toList();
        _todayAttendance = results[6] as List<Map<String, dynamic>>;
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = userErrorMessage(e);
        _loading = false;
      });
    }
    await duesFuture;
  }

  /// Outstanding balance for this tenant. Every number is computed by the
  /// server (`GET tenants/me/dues`); the portal never derives one.
  Future<void> _loadDues() async {
    setState(() {
      _duesLoading = true;
      _duesError = null;
    });
    try {
      final dues = await ref.read(tenantRepositoryProvider).myDues();
      if (!mounted) return;
      setState(() {
        _dues = dues;
        _duesLoading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _duesError = e.toString().replaceFirst('Exception: ', '');
        _duesLoading = false;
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
            onPressed: () => context.push('/tenant/notifications'),
            icon: Badge(
              isLabelVisible: _unreadCount > 0,
              label: Text(
                _unreadCount > 9 ? '9+' : '$_unreadCount',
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
                        style:
                            Theme.of(context).textTheme.headlineSmall?.copyWith(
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
                    onTap: () => context.push('/tenant/room'),
                    child: Container(
                      padding: const EdgeInsets.symmetric(
                          horizontal: 10, vertical: 6),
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
                            color: Theme.of(context)
                                .colorScheme
                                .onPrimaryContainer,
                          ),
                          const SizedBox(width: 6),
                          Text(
                            'Room ${(_profile!['room'] as Map?)?['roomNumber'] ?? '--'} · Bed ${_profile!['bedId'] ?? '--'}',
                            style: TextStyle(
                              fontSize: 12,
                              fontWeight: FontWeight.w700,
                              color: Theme.of(context)
                                  .colorScheme
                                  .onPrimaryContainer,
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
              ErrorBanner(message: _error!, onRetry: _load),
              const SizedBox(height: 12),
            ],
            _buildTodayCard(context),
            const SizedBox(height: 16),
            _buildDuesCard(context),
            const SizedBox(height: 16),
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
                if (features.messEnabled)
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
                    avatar: const Icon(Icons.local_laundry_service_outlined,
                        size: 16),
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
            if (_loading)
              const SkeletonList(count: 3)
            else if (_invoices.isEmpty && _error == null)
              EmptyState(
                message: 'No invoices yet',
                hint: 'Your outstanding balance and every open bill are on '
                    'the dues screen.',
                actionLabel: 'Open the dues view',
                onAction: () => context.go('/tenant/dues'),
              )
            else
              ..._invoices.map((inv) {
                final id =
                    inv['_id']?.toString() ?? inv['id']?.toString() ?? '';
                return ListCard(
                  title: inv['invoiceNumber']?.toString() ??
                      inv['_id']?.toString() ??
                      'Invoice',
                  subtitle: invoiceMoneyLine(inv),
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
                  onPressed: () => context.push('/tenant/complaints'),
                  child: const Text('See all'),
                ),
              ],
            ),
            const SizedBox(height: 8),
            if (_loading)
              const SkeletonList(count: 2)
            else if (_complaints.isEmpty && _error == null)
              EmptyState(
                message: 'No complaints',
                hint: 'Nothing to report right now. Raise an issue from the '
                    'complaints screen if something breaks.',
                actionLabel: 'Raise an issue',
                onAction: () => context.go('/tenant/complaints'),
              )
            else
              ..._complaints.map((c) {
                final id = c['_id']?.toString() ?? c['id']?.toString() ?? '';
                return ListCard(
                  title: c['title']?.toString() ?? 'Complaint',
                  trailing: StatusChip(label: c['status']?.toString() ?? '--'),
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

  Widget _buildTodayCard(BuildContext context) {
    final colorScheme = Theme.of(context).colorScheme;
    final meals = _todayMenu?['meals'];
    final dinnerItems = meals is Map && meals['dinner'] is List
        ? (meals['dinner'] as List)
            .map((item) =>
                item is Map ? item['name']?.toString() ?? '' : item.toString())
            .where((name) => name.trim().isNotEmpty)
            .join(', ')
        : '';
    final laundry = _laundrySlots.isEmpty
        ? 'No laundry slot today'
        : 'Laundry at ${_laundrySlots.first['slotTime'] ?? '--'}';
    final attendance = _todayAttendance.isEmpty
        ? 'No attendance mark yet'
        : 'Marked ${(_todayAttendance.first['status'] ?? 'present').toString().replaceAll('_', ' ')}';
    final dinner = dinnerItems.isEmpty
        ? 'Dinner menu not published'
        : 'Dinner: $dinnerItems';

    return Card(
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              'TODAY',
              style: TextStyle(
                fontSize: 11,
                fontWeight: FontWeight.w800,
                letterSpacing: 0.8,
                color: colorScheme.onSurfaceVariant,
              ),
            ),
            const SizedBox(height: 8),
            _todayLine(
                context, Icons.dinner_dining_outlined, dinner, '/tenant/meals'),
            _todayLine(context, Icons.local_laundry_service_outlined, laundry,
                '/tenant/laundry'),
            _todayLine(context, Icons.fact_check_outlined, attendance,
                '/tenant/attendance'),
          ],
        ),
      ),
    );
  }

  Widget _todayLine(
    BuildContext context,
    IconData icon,
    String text,
    String route,
  ) {
    final colorScheme = Theme.of(context).colorScheme;
    return InkWell(
      borderRadius: BorderRadius.circular(8),
      onTap: () => context.push(route),
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 7),
        child: Row(
          children: [
            Icon(icon, size: 18, color: colorScheme.onSurfaceVariant),
            const SizedBox(width: 10),
            Expanded(
              child: Text(
                text,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style:
                    const TextStyle(fontWeight: FontWeight.w700, fontSize: 13),
              ),
            ),
            Icon(Icons.chevron_right,
                size: 18, color: colorScheme.onSurfaceVariant),
          ],
        ),
      ),
    );
  }

  /// The outstanding balance card. This is the number the resident came for,
  /// and it comes from the server (`GET tenants/me/dues`), never from a local
  /// sum of invoice totals.
  Widget _buildDuesCard(BuildContext context) {
    final cs = Theme.of(context).colorScheme;

    if (_duesLoading) {
      return const Card(
        child: Padding(
          padding: EdgeInsets.all(16),
          child: SkeletonBlock(height: 72),
        ),
      );
    }

    if (_duesError != null) {
      return Card(
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                'Outstanding balance',
                style: Theme.of(context)
                    .textTheme
                    .titleMedium
                    ?.copyWith(fontWeight: FontWeight.w800),
              ),
              const SizedBox(height: 12),
              ErrorBanner(message: _duesError!, onRetry: _loadDues),
            ],
          ),
        ),
      );
    }

    final dues = _dues;
    if (dues == null) {
      // The dues endpoint is not served by this API build yet. Say so and
      // point at the screen that still works.
      return Card(
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                'Outstanding balance',
                style: Theme.of(context)
                    .textTheme
                    .titleMedium
                    ?.copyWith(fontWeight: FontWeight.w800),
              ),
              const SizedBox(height: 6),
              Text(
                'The dues summary is not available right now. Your invoices '
                'show the latest balance.',
                style: TextStyle(color: cs.onSurfaceVariant),
              ),
              const SizedBox(height: 12),
              OutlinedButton(
                onPressed: () => context.go('/tenant/invoices'),
                child: const Text('View invoices'),
              ),
            ],
          ),
        ),
      );
    }

    final totalDue = (dues['totalDue'] as num?)?.toDouble() ?? 0;
    final unknownBalance =
        (dues['unknownBalanceInvoices'] as num?)?.toInt() ?? 0;
    final depositHeld = (dues['depositHeld'] as num?)?.toDouble() ?? 0;
    final unpaid = dues['unpaidInvoices'];
    final openCount = unpaid is List ? unpaid.length : 0;
    final checkedOut = dues['checkedOut'] == true;

    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Expanded(
                  child: Text(
                    'Outstanding balance',
                    style: Theme.of(context)
                        .textTheme
                        .titleMedium
                        ?.copyWith(fontWeight: FontWeight.w800),
                  ),
                ),
                if (checkedOut)
                  Text(
                    'Stay closed',
                    style: TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w700,
                      color: AppTheme.mutedFor(context),
                    ),
                  ),
              ],
            ),
            const SizedBox(height: 6),
            Text(
              duesTotalText(totalDue, unknownBalance),
              style: Theme.of(context).textTheme.headlineMedium?.copyWith(
                    fontWeight: FontWeight.w800,
                    color: totalDue > 0
                        ? AppTheme.dangerTextFor(context)
                        : cs.primary,
                  ),
            ),
            const SizedBox(height: 4),
            Text(
              openCount == 0
                  ? 'No open invoices. Nothing to pay.'
                  : '$openCount open invoice${openCount == 1 ? '' : 's'}',
              style: TextStyle(
                color: cs.onSurfaceVariant,
                fontWeight: FontWeight.w600,
              ),
            ),
            if (depositHeld > 0)
              Text(
                'Deposit held ${formatMoney(depositHeld)}',
                style: TextStyle(
                  color: cs.onSurfaceVariant,
                  fontWeight: FontWeight.w600,
                  fontSize: 12,
                ),
              ),
            const SizedBox(height: 12),
            SizedBox(
              width: double.infinity,
              child: FilledButton(
                onPressed: () => context.go('/tenant/dues'),
                child: const Text('View dues'),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
