import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../auth/providers/auth_provider.dart';
import '../../../core/network/api_exception.dart';
import '../../shared/widgets/portal_widgets.dart';
import '../data/tenant_repository.dart';
import '../providers/tenant_providers.dart';

class TenantAttendanceScreen extends ConsumerStatefulWidget {
  const TenantAttendanceScreen({super.key});

  @override
  ConsumerState<TenantAttendanceScreen> createState() =>
      _TenantAttendanceScreenState();
}

class _TenantAttendanceScreenState
    extends ConsumerState<TenantAttendanceScreen> {
  bool _actionFeatureDisabled = false;
  bool _actionLoading = false;
  String? _statusFilter;

  static const List<String> _statusOptions = [
    'present',
    'absent',
    'on_leave',
    'not_returned',
  ];

  List<Map<String, dynamic>> _filterRecords(List<Map<String, dynamic>> records) {
    if (_statusFilter == null || _statusFilter!.isEmpty) return records;
    return records
        .where((r) => r['status']?.toString() == _statusFilter)
        .toList();
  }

  Map<String, List<Map<String, dynamic>>> _groupByMonth(
    List<Map<String, dynamic>> filtered,
  ) {
    final map = <String, List<Map<String, dynamic>>>{};
    for (final r in filtered) {
      final d = r['date']?.toString() ?? '';
      final key = d.length >= 7 ? d.substring(0, 7) : 'unknown';
      map.putIfAbsent(key, () => []).add(r);
    }
    final sortedKeys = map.keys.toList()..sort((a, b) => b.compareTo(a));
    return {for (final k in sortedKeys) k: map[k]!};
  }

  String _monthLabel(String key) {
    try {
      final parts = key.split('-');
      final dt = DateTime(int.parse(parts[0]), int.parse(parts[1]));
      const months = [
        'January', 'February', 'March', 'April', 'May', 'June',
        'July', 'August', 'September', 'October', 'November', 'December'
      ];
      return '${months[dt.month - 1]} ${dt.year}';
    } catch (_) {
      return key;
    }
  }

  Future<void> _refresh() async {
    setState(() => _actionFeatureDisabled = false);
    await ref.read(tenantAttendanceProvider.notifier).refresh();
  }

  String? _computeTodayStatus(List<Map<String, dynamic>> rows) {
    final today = DateTime.now();
    final todayStr =
        '${today.year}-${today.month.toString().padLeft(2, '0')}-${today.day.toString().padLeft(2, '0')}';
    final todayRecord = rows.where((r) {
      final d = r['date']?.toString() ?? '';
      return d.startsWith(todayStr);
    }).toList();
    if (todayRecord.isEmpty) {
      return null;
    } else if (todayRecord[0]['checkOut'] != null) {
      return 'checked_out';
    } else if (todayRecord[0]['checkIn'] != null) {
      return 'checked_in';
    } else {
      return todayRecord[0]['status']?.toString();
    }
  }

  Future<String?> _resolveTenantId() async {
    final id = await ref.read(authProvider.notifier).ensureTenantId();
    if (id == null || id.isEmpty) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('Tenant profile not linked. Contact admin.'),
          ),
        );
      }
      return null;
    }
    return id;
  }

  Future<void> _doCheckIn() async {
    final tenantId = await _resolveTenantId();
    if (tenantId == null) return;
    setState(() => _actionLoading = true);
    try {
      await ref.read(tenantRepositoryProvider).checkIn(tenantId);
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Checked in successfully')),
      );
      await ref.read(tenantAttendanceProvider.notifier).refresh();
    } on ApiException catch (e) {
      if (!mounted) return;
      if (e.isFeatureDisabled) {
        setState(() => _actionFeatureDisabled = true);
      } else {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(e.message)),
        );
      }
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
            content: Text(e.toString().replaceFirst('Exception: ', ''))),
      );
    } finally {
      if (mounted) setState(() => _actionLoading = false);
    }
  }

  Future<void> _doCheckOut() async {
    final tenantId = await _resolveTenantId();
    if (tenantId == null) return;
    setState(() => _actionLoading = true);
    try {
      await ref.read(tenantRepositoryProvider).checkOut(tenantId);
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Checked out successfully')),
      );
      await ref.read(tenantAttendanceProvider.notifier).refresh();
    } on ApiException catch (e) {
      if (!mounted) return;
      if (e.isFeatureDisabled) {
        setState(() => _actionFeatureDisabled = true);
      } else {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(e.message)),
        );
      }
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
            content: Text(e.toString().replaceFirst('Exception: ', ''))),
      );
    } finally {
      if (mounted) setState(() => _actionLoading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final cs = Theme.of(context).colorScheme;
    final attendanceAsync = ref.watch(tenantAttendanceProvider);
    final records =
        attendanceAsync.valueOrNull ?? const <Map<String, dynamic>>[];
    final loading = attendanceAsync.isLoading && !attendanceAsync.hasValue;
    final errObj = attendanceAsync.hasError ? attendanceAsync.error : null;
    final featureDisabled = _actionFeatureDisabled ||
        (errObj is ApiException && errObj.isFeatureDisabled);
    final error = errObj is ApiException
        ? errObj.message
        : errObj?.toString().replaceFirst('Exception: ', '');

    final todayStatus = _computeTodayStatus(records);
    final filtered = _filterRecords(records);
    final groupedByMonth = _groupByMonth(filtered);

    return Scaffold(
      appBar: AppBar(title: const Text('Attendance')),
      body: RefreshIndicator(
        onRefresh: _refresh,
        child: loading
            ? const SkeletonList(cardCount: 4, height: 80)
            : featureDisabled
                ? const FeatureDisabledWidget()
                : ListView(
                    padding: const EdgeInsets.all(16),
                    children: [
                      if (error != null) ...[
                        ErrorBanner(message: error),
                        const SizedBox(height: 12),
                      ],
                      // Today's status card
                      Card(
                        child: Padding(
                          padding: const EdgeInsets.all(16),
                          child: Column(
                            children: [
                              Text('Today',
                                  style: Theme.of(context)
                                      .textTheme
                                      .titleMedium
                                      ?.copyWith(
                                          fontWeight: FontWeight.w800)),
                              const SizedBox(height: 8),
                              if (todayStatus == null)
                                const Text('Not checked in yet')
                              else if (todayStatus == 'checked_in')
                                Text('Checked in',
                                    style: TextStyle(
                                        color: cs.primary,
                                        fontWeight: FontWeight.w700))
                              else if (todayStatus == 'checked_out')
                                Text('Checked out',
                                    style: TextStyle(
                                        color: cs.onSurfaceVariant,
                                        fontWeight: FontWeight.w700))
                              else
                                Text(todayStatus),
                              const SizedBox(height: 12),
                              Row(
                                children: [
                                  Expanded(
                                    child: FilledButton(
                                      onPressed: _actionLoading ||
                                              todayStatus != null
                                          ? null
                                          : _doCheckIn,
                                      child: const Text('Check In'),
                                    ),
                                  ),
                                  const SizedBox(width: 12),
                                  Expanded(
                                    child: FilledButton.tonal(
                                      onPressed: _actionLoading ||
                                              todayStatus != 'checked_in'
                                          ? null
                                          : _doCheckOut,
                                      child: const Text('Check Out'),
                                    ),
                                  ),
                                ],
                              ),
                            ],
                          ),
                        ),
                      ),
                      const SizedBox(height: 16),
                      Text('History',
                          style: Theme.of(context)
                              .textTheme
                              .titleMedium
                              ?.copyWith(fontWeight: FontWeight.w800)),
                      const SizedBox(height: 8),
                      Wrap(
                        spacing: 8,
                        children: [
                          ChoiceChip(
                            label: const Text('All'),
                            selected: _statusFilter == null,
                            onSelected: (_) => setState(() => _statusFilter = null),
                          ),
                          ..._statusOptions.map((s) => ChoiceChip(
                                label: Text(s.replaceAll('_', ' ')),
                                selected: _statusFilter == s,
                                onSelected: (_) => setState(
                                    () => _statusFilter = _statusFilter == s ? null : s),
                              )),
                        ],
                      ),
                      const SizedBox(height: 8),
                      if (filtered.isEmpty)
                        const EmptyState(message: 'No attendance records')
                      else
                        ...groupedByMonth.entries.expand((entry) => [
                              Padding(
                                padding: const EdgeInsets.only(top: 12, bottom: 4),
                                child: Text(_monthLabel(entry.key),
                                    style: Theme.of(context)
                                        .textTheme
                                        .titleSmall
                                        ?.copyWith(fontWeight: FontWeight.w800)),
                              ),
                              ...entry.value.map((r) => ListCard(
                                    title: formatDate(r['date']),
                                    subtitle:
                                        'In: ${r['checkIn'] != null ? formatTime(r['checkIn']) : '--'} · Out: ${r['checkOut'] != null ? formatTime(r['checkOut']) : '--'}',
                                    trailing: StatusChip(
                                        label: r['status']?.toString() ?? '--'),
                                  )),
                            ]),
                    ],
                  ),
      ),
    );
  }
}
