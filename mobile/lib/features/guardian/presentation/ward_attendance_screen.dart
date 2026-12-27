import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/network/api_exception.dart';
import '../../shared/widgets/portal_widgets.dart';
import 'guardian_sign_out.dart';
import 'ward_screen.dart';
import '../../../core/utils/user_error_message.dart';

class GuardianAttendanceScreen extends ConsumerStatefulWidget {
  const GuardianAttendanceScreen({super.key});

  @override
  ConsumerState<GuardianAttendanceScreen> createState() =>
      _GuardianAttendanceScreenState();
}

class _GuardianAttendanceScreenState
    extends ConsumerState<GuardianAttendanceScreen> {
  bool _loading = true;
  String? _error;
  bool _featureDisabled = false;
  List<Map<String, dynamic>> _rows = [];
  String? _sharingLevel;
  String? _statusFilter;
  DateTime? _fromDate;
  DateTime? _toDate;

  String? _fmt(DateTime? d) => d == null
      ? null
      : '${d.year}-${d.month.toString().padLeft(2, '0')}-${d.day.toString().padLeft(2, '0')}';

  DateTime _clampDate(DateTime date, DateTime firstDate, DateTime lastDate) {
    if (date.isBefore(firstDate)) return firstDate;
    if (date.isAfter(lastDate)) return lastDate;
    return date;
  }

  static const List<String> _statusOptions = [
    'present',
    'absent',
    'on_leave',
    'not_returned',
  ];

  List<Map<String, dynamic>> get _filtered {
    if (_statusFilter == null || _statusFilter!.isEmpty) return _rows;
    return _rows
        .where((r) => r['status']?.toString() == _statusFilter)
        .toList();
  }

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
      final result =
          await ref.read(guardianRepositoryProvider).wardAttendanceMeta(
                limit: 100,
                fromDate: _fmt(_fromDate),
                toDate: _fmt(_toDate),
              );
      if (!mounted) return;
      setState(() {
        _rows = result.rows;
        _sharingLevel = result.sharingLevel;
        _loading = false;
      });
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() {
        _featureDisabled = e.isFeatureDisabled;
        _error = e.message;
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

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Ward attendance'),
        actions: [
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
        child: _loading
            ? const SkeletonList(cardCount: 5, height: 72)
            : _featureDisabled
                ? ListView(
                    physics: const AlwaysScrollableScrollPhysics(),
                    children: const [
                      SizedBox(height: 80),
                      FeatureDisabledWidget(
                        message:
                            'Attendance tracking is not enabled for this PG. Contact the PG manager.',
                      ),
                    ],
                  )
                : ListView(
                    padding: const EdgeInsets.all(16),
                    children: [
                      if (_error != null) ...[
                        ErrorBanner(message: _error!, onRetry: _load),
                        const SizedBox(height: 12),
                      ],
                      Wrap(
                        spacing: 8,
                        children: [
                          ChoiceChip(
                            label: const Text('All'),
                            selected: _statusFilter == null,
                            onSelected: (_) =>
                                setState(() => _statusFilter = null),
                          ),
                          ..._statusOptions.map((s) => ChoiceChip(
                                label: Text(humanStatusLabel(s)),
                                selected: _statusFilter == s,
                                onSelected: (_) => setState(() =>
                                    _statusFilter =
                                        _statusFilter == s ? null : s),
                              )),
                        ],
                      ),
                      const SizedBox(height: 8),
                      Row(
                        children: [
                          Expanded(
                            child: OutlinedButton.icon(
                              onPressed: () async {
                                final now = DateTime.now();
                                final firstDate = DateTime(2020);
                                final lastDate =
                                    DateTime(now.year, now.month, now.day);
                                final initialDate = _clampDate(
                                  _fromDate ?? lastDate,
                                  firstDate,
                                  lastDate,
                                );
                                final d = await showDatePicker(
                                  context: context,
                                  firstDate: firstDate,
                                  lastDate: lastDate,
                                  initialDate: initialDate,
                                );
                                if (d == null) return;
                                setState(() {
                                  _fromDate = d;
                                  if (_toDate != null && _toDate!.isBefore(d)) {
                                    _toDate = d;
                                  }
                                });
                                _load();
                              },
                              icon: const Icon(Icons.date_range, size: 16),
                              label: Text(_fromDate == null
                                  ? 'From'
                                  : _fmt(_fromDate)!),
                            ),
                          ),
                          const SizedBox(width: 8),
                          Expanded(
                            child: OutlinedButton.icon(
                              onPressed: () async {
                                final now = DateTime.now();
                                final lastDate =
                                    DateTime(now.year, now.month, now.day);
                                final firstDate = _fromDate != null &&
                                        !_fromDate!.isAfter(lastDate)
                                    ? _fromDate!
                                    : DateTime(2020);
                                final initialDate = _clampDate(
                                  _toDate ?? lastDate,
                                  firstDate,
                                  lastDate,
                                );
                                final d = await showDatePicker(
                                  context: context,
                                  firstDate: firstDate,
                                  lastDate: lastDate,
                                  initialDate: initialDate,
                                );
                                if (d == null) return;
                                setState(() => _toDate = d);
                                _load();
                              },
                              icon: const Icon(Icons.date_range, size: 16),
                              label:
                                  Text(_toDate == null ? 'To' : _fmt(_toDate)!),
                            ),
                          ),
                          if (_fromDate != null || _toDate != null)
                            IconButton(
                              tooltip: 'Clear dates',
                              icon: const Icon(Icons.clear),
                              onPressed: () {
                                setState(() {
                                  _fromDate = null;
                                  _toDate = null;
                                });
                                _load();
                              },
                            ),
                        ],
                      ),
                      const SizedBox(height: 8),
                      if (_filtered.isEmpty && _error == null)
                        EmptyState(
                          message: _sharingLevel == 'hidden'
                              ? 'Not shared with you'
                              : 'No attendance records',
                          hint: _sharingLevel == 'hidden'
                              ? 'The resident has chosen not to share attendance details.'
                              : _statusFilter == null &&
                                      _fromDate == null &&
                                      _toDate == null
                                  ? 'Your ward\'s check-in and check-out history '
                                      'will appear here.'
                                  : 'No record matches this filter or date range.',
                          actionLabel: _statusFilter == null &&
                                  _fromDate == null &&
                                  _toDate == null
                              ? null
                              : 'Show all records',
                          onAction: _statusFilter == null &&
                                  _fromDate == null &&
                                  _toDate == null
                              ? null
                              : () {
                                  setState(() {
                                    _statusFilter = null;
                                    _fromDate = null;
                                    _toDate = null;
                                  });
                                  _load();
                                },
                        )
                      else
                        ...groupAttendanceByMonth(_filtered)
                            .entries
                            .expand((entry) => [
                                  Padding(
                                    padding: const EdgeInsets.only(
                                        top: 12, bottom: 4),
                                    child: Text(formatMonthLabel(entry.key),
                                        style: const TextStyle(
                                            fontWeight: FontWeight.w800)),
                                  ),
                              ...entry.value.map((r) {
                                final nextDay = attendanceCheckoutIsNextDay(r)
                                    ? ' next day'
                                    : '';
                                return ListCard(
                                  title: formatDate(r['date']),
                                  subtitle:
                                      'In: ${formatTime(r['checkInTime'] ?? r['checkIn'])}\nOut: ${formatTime(r['checkOutTime'] ?? r['checkOut'])}$nextDay',
                                  trailing: StatusChip(
                                    label: r['status']?.toString() ?? '--',
                                  ),
                                );
                              }),
                            ]),
                    ],
                  ),
      ),
    );
  }
}
