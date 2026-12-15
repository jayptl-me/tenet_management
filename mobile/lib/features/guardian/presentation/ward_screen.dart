import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../../core/config/app_features.dart';
import '../../../core/network/api_exception.dart';
import '../../../core/theme/app_theme.dart';
import '../../auth/providers/auth_provider.dart';
import '../../shared/widgets/portal_widgets.dart';
import '../data/guardian_repository.dart';
import '../../../core/utils/user_error_message.dart';
import 'guardian_sign_out.dart';

final guardianRepositoryProvider = Provider(
  (ref) => GuardianRepository(ref.watch(apiClientProvider)),
);

class GuardianWardScreen extends ConsumerStatefulWidget {
  const GuardianWardScreen({super.key});

  @override
  ConsumerState<GuardianWardScreen> createState() => _GuardianWardScreenState();
}

class _GuardianWardScreenState extends ConsumerState<GuardianWardScreen> {
  bool _loading = true;
  String? _error;
  bool _featureDisabled = false;
  Map<String, dynamic>? _ward;
  List<Map<String, dynamic>> _todayAttendance = [];

  @override
  void initState() {
    super.initState();
    Future.microtask(_load);
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
      _featureDisabled = false;
    });
    try {
      final repo = ref.read(guardianRepositoryProvider);
      final now = DateTime.now();
      final today =
          '${now.year}-${now.month.toString().padLeft(2, '0')}-${now.day.toString().padLeft(2, '0')}';
      final results = await Future.wait([
        repo.ward(),
        repo
            .wardAttendance(fromDate: today, toDate: today, limit: 5)
            .catchError((_) => <Map<String, dynamic>>[]),
      ]);
      if (!mounted) return;
      setState(() {
        _ward = results[0] as Map<String, dynamic>?;
        _todayAttendance = results[1] as List<Map<String, dynamic>>;
        _loading = false;
      });
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() {
        _featureDisabled = e.isFeatureDisabled;
        _ward = e.statusCode == 404 ? null : _ward;
        _error = e.isFeatureDisabled || e.statusCode == 404 ? null : e.message;
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = userErrorMessage(e);
        _loading = false;
      });
    }
  }

  String _todayLine() {
    if (_todayAttendance.isEmpty) return 'Today: no attendance mark yet';
    final row = _todayAttendance.first;
    final status =
        (row['status']?.toString() ?? 'unknown').replaceAll('_', ' ');
    if (status == 'present') {
      final marked = formatTime(row['checkInTime'] ?? row['checkIn']);
      return marked == '—'
          ? 'Today: present'
          : 'Today: present, marked $marked';
    }
    return 'Today: $status';
  }

  Future<void> _callNumber(String phone) async {
    if (phone.isEmpty) return;
    final uri = Uri(scheme: 'tel', path: phone);
    try {
      if (await canLaunchUrl(uri)) {
        await launchUrl(uri);
      }
    } catch (_) {
      // Silent: tel links unsupported on this platform (e.g. desktop web).
    }
  }

  @override
  Widget build(BuildContext context) {
    final user = ref.watch(authProvider).user;
    final cs = Theme.of(context).colorScheme;
    final features = ref.watch(appFeaturesProvider).valueOrNull;
    final tenant = _ward?['tenant'] as Map?;
    final tenantUser = tenant?['user'] as Map?;
    final room = tenant?['room'] as Map?;
    final floor = room?['floor'] as Map?;

    final wardName = tenantUser?['name']?.toString() ?? 'Ward';
    final wardPhone = tenantUser?['phone']?.toString() ?? '';
    final roomNumber = room?['roomNumber']?.toString() ?? 'N/A';
    final bedId = tenant?['bedId']?.toString() ?? '--';
    final floorLabel = floor?['label']?.toString();
    final moveIn = tenant?['moveInDate'];

    final dues = _ward?['duesSummary'] as Map?;
    final unknownBalanceInvoices =
        (dues?['unknownBalanceInvoices'] as num?)?.toInt() ?? 0;
    // U3: duesSummary null means the resident shares no dues (hidden).
    final duesHidden = dues == null;
    final totalDue = (dues?['totalDue'] as num?) ?? 0;
    final unpaidCount = (dues?['unpaidCount'] as num?) ?? 0;
    final electricityDues = (dues?['electricityDues'] as num?) ?? 0;
    final pendingPayments = (dues?['pendingPayments'] as num?)?.toInt() ?? 0;
    final isClear = dues?['isClear'] == true && unknownBalanceInvoices == 0;

    return Scaffold(
      appBar: AppBar(
        title: const Text('Ward overview'),
        actions: [
          IconButton(
            tooltip: 'My Profile',
            icon: const Icon(Icons.person_outline),
            onPressed: () => context.push('/guardian/profile'),
          ),
          IconButton(
            onPressed: _load,
            icon: const Icon(Icons.refresh),
            tooltip: 'Refresh',
          ),
          IconButton(
            tooltip: 'Sign out',
            icon: const Icon(Icons.logout),
            onPressed: () => confirmGuardianSignOut(context, ref),
          ),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: _load,
        child: _featureDisabled && !_loading
            ? ListView(
                physics: const AlwaysScrollableScrollPhysics(),
                children: const [
                  SizedBox(height: 80),
                  FeatureDisabledWidget(
                    message:
                        'Guardian portal is not enabled. Contact the PG manager.',
                  ),
                ],
              )
            : ListView(
                padding: const EdgeInsets.all(16),
                children: [
                  Text(
                    _ward == null
                        ? 'Signed in as ${user?.name ?? 'guardian'}'
                        : 'Your ward, $wardName',
                    style: TextStyle(
                      color: cs.onSurfaceVariant,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                  const SizedBox(height: 12),
                  if (_error != null) ...[
                    ErrorBanner(message: _error!, onRetry: _load),
                    const SizedBox(height: 12),
                  ],
                  if (_loading)
                    const SkeletonList(cardCount: 3, height: 110)
                  else if (_ward == null && _error == null)
                    const EmptyState(
                      message: 'No ward linked to this account',
                      hint: 'A ward has to be linked to this account before '
                          'anything can be shown here.',
                    )
                  else ...[
                    // ── Ward card ──────────────────────────────
                    Card(
                      child: Padding(
                        padding: const EdgeInsets.all(16),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Row(
                              children: [
                                CircleAvatar(
                                  radius: 22,
                                  backgroundColor:
                                      cs.primary.withValues(alpha: 0.12),
                                  child: Text(
                                    wardName.isNotEmpty
                                        ? wardName[0].toUpperCase()
                                        : 'W',
                                    style: TextStyle(
                                      fontSize: 18,
                                      fontWeight: FontWeight.w900,
                                      color: cs.primary,
                                    ),
                                  ),
                                ),
                                const SizedBox(width: 12),
                                Expanded(
                                  child: Column(
                                    crossAxisAlignment:
                                        CrossAxisAlignment.start,
                                    children: [
                                      Text(
                                        wardName,
                                        style: const TextStyle(
                                          fontSize: 16,
                                          fontWeight: FontWeight.w800,
                                        ),
                                      ),
                                      const SizedBox(height: 2),
                                      Text(
                                        'Room $roomNumber · Bed $bedId',
                                        style: TextStyle(
                                          fontSize: 13,
                                          color: cs.onSurfaceVariant,
                                          fontWeight: FontWeight.w600,
                                        ),
                                      ),
                                    ],
                                  ),
                                ),
                                StatusChip(
                                  label: (tenant?['isActive'] == true)
                                      ? 'active'
                                      : 'inactive',
                                ),
                              ],
                            ),
                            const Divider(height: 24),
                            _row('Floor', floorLabel ?? '--'),
                            _row('Move-in', formatDate(moveIn)),
                            const SizedBox(height: 10),
                            InkWell(
                              onTap: () => context.push('/guardian/attendance'),
                              borderRadius: BorderRadius.circular(10),
                              child: Container(
                                padding: const EdgeInsets.symmetric(
                                  horizontal: 12,
                                  vertical: 10,
                                ),
                                decoration: BoxDecoration(
                                  color: cs.surfaceContainerHighest
                                      .withValues(alpha: 0.45),
                                  borderRadius: BorderRadius.circular(10),
                                ),
                                child: Row(
                                  children: [
                                    Icon(
                                      Icons.event_available_outlined,
                                      size: 17,
                                      color: cs.onSurfaceVariant,
                                    ),
                                    const SizedBox(width: 8),
                                    Expanded(
                                      child: Text(
                                        _todayLine(),
                                        style: TextStyle(
                                          fontSize: 13,
                                          fontWeight: FontWeight.w700,
                                          color: cs.onSurface,
                                        ),
                                      ),
                                    ),
                                    Icon(
                                      Icons.chevron_right,
                                      size: 18,
                                      color: cs.onSurfaceVariant,
                                    ),
                                  ],
                                ),
                              ),
                            ),
                            if (wardPhone.isNotEmpty)
                              Padding(
                                padding: const EdgeInsets.only(top: 10),
                                child: OutlinedButton.icon(
                                  onPressed: () => _callNumber(wardPhone),
                                  icon:
                                      const Icon(Icons.call_outlined, size: 18),
                                  label: const Text('Call ward'),
                                ),
                              ),
                          ],
                        ),
                      ),
                    ),
                    const SizedBox(height: 12),

                    // ── Fee & rent status ──────────────────────
                    Card(
                      child: Padding(
                        padding: const EdgeInsets.all(16),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Row(
                              mainAxisAlignment: MainAxisAlignment.spaceBetween,
                              children: [
                                const Text(
                                  'Fee & Rent Status',
                                  style: TextStyle(
                                    fontWeight: FontWeight.w800,
                                    fontSize: 16,
                                  ),
                                ),
                                StatusChip(
                                  label: duesHidden
                                      ? 'Not shared'
                                      : unknownBalanceInvoices > 0
                                          ? 'Balance unavailable'
                                          : isClear
                                              ? 'Paid'
                                              : 'Pending',
                                ),
                              ],
                            ),
                            const SizedBox(height: 10),
                            _row(
                              'Outstanding balance',
                              duesHidden
                                  ? 'Not shared'
                                  : duesTotalText(
                                      isClear ? 0 : totalDue,
                                      unknownBalanceInvoices,
                                    ),
                            ),
                            if (!duesHidden)
                              _row(
                                'Open invoices',
                                '$unpaidCount invoice${unpaidCount == 1 ? '' : 's'}',
                              ),
                            if (!duesHidden && electricityDues > 0)
                              _row(
                                'Electricity dues',
                                formatMoney(electricityDues),
                              ),
                            if (!duesHidden && pendingPayments > 0)
                              _row(
                                'Pending payments',
                                '$pendingPayments payment${pendingPayments == 1 ? '' : 's'}',
                              ),
                            if (!duesHidden && dues['latestMonth'] != null)
                              _row(
                                'Oldest open cycle',
                                'since ${formatMonthLabel(dues['latestMonth'])}',
                              ),
                            if (!duesHidden &&
                                (!isClear || unknownBalanceInvoices > 0)) ...[
                              const SizedBox(height: 12),
                              Container(
                                padding: const EdgeInsets.all(12),
                                decoration: BoxDecoration(
                                  color:
                                      AppTheme.warningBannerColors(context).bg,
                                  borderRadius: BorderRadius.circular(8),
                                ),
                                child: Row(
                                  children: [
                                    Icon(
                                      Icons.info_outline,
                                      size: 18,
                                      color:
                                          AppTheme.warningBannerColors(context)
                                              .text,
                                    ),
                                    const SizedBox(width: 8),
                                    Expanded(
                                      child: Text(
                                        unknownBalanceInvoices > 0
                                            ? (unknownBalanceInvoices == 1
                                                ? '1 open invoice has an unavailable balance. Contact the PG office to confirm the exact amount due.'
                                                : '$unknownBalanceInvoices open invoices have unavailable balances. Contact the PG office to confirm the exact amount due.')
                                            : 'Dues can be settled by the resident via UPI QR or at the PG reception.',
                                        style: TextStyle(
                                          fontSize: 12,
                                          color: AppTheme.warningBannerColors(
                                                  context)
                                              .text,
                                          fontWeight: FontWeight.w500,
                                        ),
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                            ],
                          ],
                        ),
                      ),
                    ),
                    const SizedBox(height: 12),

                    // ── Navigation ─────────────────────────────
                    Card(
                      child: Column(
                        children: [
                          if (features?.attendanceEnabled == true) ...[
                            ListTile(
                              leading: const Icon(Icons.calendar_month_outlined,
                                  color: AppTheme.brand),
                              title: const Text('Ward Attendance',
                                  style:
                                      TextStyle(fontWeight: FontWeight.w700)),
                              subtitle: const Text(
                                  'View ward attendance history grouped by month'),
                              trailing: const Icon(Icons.chevron_right),
                              onTap: () => context.go('/guardian/attendance'),
                            ),
                            const Divider(height: 1),
                          ],
                          ListTile(
                            leading: const Icon(Icons.campaign_outlined,
                                color: AppTheme.brand),
                            title: const Text('PG Notices',
                                style: TextStyle(fontWeight: FontWeight.w700)),
                            subtitle: const Text(
                                'View updates and announcements from the PG'),
                            trailing: const Icon(Icons.chevron_right),
                            onTap: () => context.go('/guardian/notices'),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(height: 12),

                    // ── Guardian link ──────────────────────────
                    Card(
                      child: Padding(
                        padding: const EdgeInsets.all(16),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            const Text(
                              'Your link',
                              style: TextStyle(fontWeight: FontWeight.w800),
                            ),
                            const SizedBox(height: 8),
                            _row(
                              'Relation',
                              (_ward?['relation']?.toString() ?? '--')
                                  .replaceAll('_', ' '),
                            ),
                            _row(
                              'Guardian phone',
                              _ward?['phone']?.toString() ??
                                  user?.phone ??
                                  '--',
                            ),
                          ],
                        ),
                      ),
                    ),
                    const SizedBox(height: 16),
                    Card(
                      child: ListTile(
                        leading:
                            const Icon(Icons.logout, color: AppTheme.danger),
                        title: const Text(
                          'Sign out',
                          style: TextStyle(
                            color: AppTheme.danger,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                        subtitle: const Text('Log out of the guardian portal'),
                        onTap: () => confirmGuardianSignOut(context, ref),
                      ),
                    ),
                  ],
                ],
              ),
      ),
    );
  }

  Widget _row(String label, String value) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 4),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Text(
            label,
            style: TextStyle(
              color: Theme.of(context).colorScheme.onSurfaceVariant,
              fontWeight: FontWeight.w600,
              fontSize: 13,
            ),
          ),
          Flexible(
            child: Text(
              value,
              textAlign: TextAlign.right,
              style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13),
            ),
          ),
        ],
      ),
    );
  }
}
