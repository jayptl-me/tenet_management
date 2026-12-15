import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:geolocator/geolocator.dart';

import '../../auth/providers/auth_provider.dart';
import '../../../core/network/api_exception.dart';
import '../../shared/widgets/pagination_footer.dart';
import '../../shared/widgets/portal_widgets.dart';
import 'home_screen.dart';
import '../../../core/utils/user_error_message.dart';
import '../../../core/widgets/toast.dart';

class TenantAttendanceScreen extends ConsumerStatefulWidget {
  const TenantAttendanceScreen({super.key});

  @override
  ConsumerState<TenantAttendanceScreen> createState() =>
      _TenantAttendanceScreenState();
}

class _TenantAttendanceScreenState
    extends ConsumerState<TenantAttendanceScreen> {
  PaginatedListState<Map<String, dynamic>> _pageState =
      const PaginatedListState.initial();
  bool _loading = true;
  String? _error;
  bool _featureDisabled = false;
  bool _actionLoading = false;
  String? _todayStatus;
  String? _statusFilter;
  int _loadGeneration = 0;

  List<Map<String, dynamic>> get _records => _pageState.items;

  static const List<String> _statusOptions = [
    'present',
    'absent',
    'on_leave',
    'not_returned',
  ];

  @override
  void initState() {
    super.initState();
    Future.microtask(_load);
  }

  Future<void> _load() async {
    final generation = ++_loadGeneration;
    final activeStatus = _statusFilter;
    setState(() {
      _loading = true;
      _error = null;
      _featureDisabled = false;
    });
    try {
      final response = await ref.read(tenantRepositoryProvider).myAttendance(
            status: activeStatus,
            page: 1,
            limit: 100,
          );
      if (!mounted || generation != _loadGeneration) return;
      if (activeStatus == null || activeStatus.isEmpty) {
        _updateTodayStatus(response.items);
      }
      setState(() {
        _pageState = _pageState.withFirstPage(response);
        _loading = false;
      });
    } on ApiException catch (e) {
      if (!mounted || generation != _loadGeneration) return;
      setState(() {
        _featureDisabled = e.isFeatureDisabled;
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
    final activeStatus = _statusFilter;
    setState(() {
      _pageState = _pageState.startingLoadMore();
    });
    try {
      final response = await ref.read(tenantRepositoryProvider).myAttendance(
            status: activeStatus,
            page: nextPage,
            limit: 100,
          );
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

  void _setStatusFilter(String? status) {
    if (_statusFilter == status) return;
    setState(() => _statusFilter = status);
    _load();
  }

  void _updateTodayStatus(List<Map<String, dynamic>> rows) {
    final today = DateTime.now();
    final todayStr =
        '${today.year}-${today.month.toString().padLeft(2, '0')}-${today.day.toString().padLeft(2, '0')}';
    final todayRecord = rows.where((r) {
      final d = r['date']?.toString() ?? '';
      return d.startsWith(todayStr);
    }).toList();
    if (todayRecord.isEmpty) {
      _todayStatus = null;
    } else if (todayRecord[0]['checkOut'] != null) {
      _todayStatus = 'checked_out';
    } else if (todayRecord[0]['checkIn'] != null) {
      _todayStatus = 'checked_in';
    } else {
      _todayStatus = todayRecord[0]['status']?.toString();
    }
  }

  Future<String?> _resolveTenantId() async {
    final id = await ref.read(authProvider.notifier).ensureTenantId();
    if (id == null || id.isEmpty) {
      if (mounted) {
        Toast.show(
          context,
          'Tenant profile not linked. Contact admin.',
          type: ToastType.error,
        );
      }
      return null;
    }
    return id;
  }

  bool _isMinorOrUnknownAge(Map<String, dynamic>? profile) {
    final verification = profile?['verificationProfile'];
    final dobRaw = verification is Map ? verification['dob'] : null;
    if (dobRaw == null || dobRaw.toString().isEmpty) return true;
    final dob = DateTime.tryParse(dobRaw.toString());
    if (dob == null) return true;
    final now = DateTime.now().toUtc();
    var age = now.year - dob.toUtc().year;
    final monthDelta = now.month - dob.toUtc().month;
    if (monthDelta < 0 || (monthDelta == 0 && now.day < dob.toUtc().day)) {
      age -= 1;
    }
    return age < 18;
  }

  bool _hasAttendanceLocationConsent(Map<String, dynamic>? profile) {
    final consent = profile?['attendanceLocationConsent'];
    return consent is Map && consent['givenAt'] != null;
  }

  Future<bool> _showLocationConsentDialog() async {
    final agreed = await showDialog<bool>(
      context: context,
      barrierDismissible: false,
      builder: (ctx) => AlertDialog(
        title: const Text('Attendance location privacy'),
        content: const SingleChildScrollView(
          child: Text(
            'Tenet uses your precise location only when you tap check-in or check-out, only because this resident is under 18 or their date of birth is not verified. Tenet checks whether you are inside the PG attendance area and keeps only distance and accuracy proof, not raw coordinates. Location is never tracked continuously, never used for advertising, and never shared with third parties. If GPS fails, the front desk can verify attendance manually.',
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: const Text('Not now'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(ctx, true),
            child: const Text('I understand and agree'),
          ),
        ],
      ),
    );
    return agreed == true;
  }

  Future<Map<String, dynamic>?> _captureLocationProof(bool required) async {
    if (!required) return null;

    final serviceEnabled = await Geolocator.isLocationServiceEnabled();
    if (!serviceEnabled) {
      throw Exception(
        'Location services are off. Turn them on and try again, or contact the front desk.',
      );
    }

    var permission = await Geolocator.checkPermission();
    if (permission == LocationPermission.denied) {
      permission = await Geolocator.requestPermission();
    }
    if (permission == LocationPermission.denied ||
        permission == LocationPermission.deniedForever) {
      throw Exception(
        'Location permission is needed for attendance verification. Allow it and try again, or contact the front desk.',
      );
    }

    final position = await Geolocator.getCurrentPosition(
      locationSettings: const LocationSettings(
        accuracy: LocationAccuracy.high,
        timeLimit: Duration(seconds: 12),
      ),
    );
    return {
      'latitude': position.latitude,
      'longitude': position.longitude,
      'accuracyMeters': position.accuracy,
      'isMocked': position.isMocked,
      'capturedAt': position.timestamp.toUtc().toIso8601String(),
    };
  }

  Future<Map<String, dynamic>?> _attendanceLocation(String tenantId) async {
    Map<String, dynamic>? profile;
    try {
      profile =
          await ref.read(tenantRepositoryProvider).tenantProfile(tenantId);
    } catch (_) {
      profile = null;
    }
    final strict = profile == null ? true : _isMinorOrUnknownAge(profile);
    if (!strict) return null;

    if (!_hasAttendanceLocationConsent(profile)) {
      if (!mounted) return null;
      final agreed = await _showLocationConsentDialog();
      if (!agreed) {
        throw Exception(
          'Attendance location privacy consent is required for self check-in. You can contact the front desk instead.',
        );
      }
      await ref
          .read(tenantRepositoryProvider)
          .recordAttendanceLocationConsent();
    }

    return _captureLocationProof(true);
  }

  Future<void> _doCheckIn() async {
    final tenantId = await _resolveTenantId();
    if (tenantId == null) return;
    setState(() => _actionLoading = true);
    try {
      final location = await _attendanceLocation(tenantId);
      await ref
          .read(tenantRepositoryProvider)
          .checkIn(tenantId, location: location);
      if (!mounted) return;
      Toast.show(context, 'Checked in successfully', type: ToastType.success);
      _load();
    } on ApiException catch (e) {
      if (!mounted) return;
      if (e.isFeatureDisabled) {
        setState(() => _featureDisabled = true);
      } else {
        Toast.show(context, e.message, type: ToastType.error);
      }
    } catch (e) {
      if (!mounted) return;
      Toast.show(context, userErrorMessage(e), type: ToastType.error);
    } finally {
      if (mounted) setState(() => _actionLoading = false);
    }
  }

  Future<void> _doCheckOut() async {
    final tenantId = await _resolveTenantId();
    if (tenantId == null) return;
    setState(() => _actionLoading = true);
    try {
      final location = await _attendanceLocation(tenantId);
      await ref
          .read(tenantRepositoryProvider)
          .checkOut(tenantId, location: location);
      if (!mounted) return;
      Toast.show(context, 'Checked out successfully', type: ToastType.success);
      _load();
    } on ApiException catch (e) {
      if (!mounted) return;
      if (e.isFeatureDisabled) {
        setState(() => _featureDisabled = true);
      } else {
        Toast.show(context, e.message, type: ToastType.error);
      }
    } catch (e) {
      if (!mounted) return;
      Toast.show(context, userErrorMessage(e), type: ToastType.error);
    } finally {
      if (mounted) setState(() => _actionLoading = false);
    }
  }

  String _verificationLabel(Map<String, dynamic> record) {
    switch (record['verificationStatus']?.toString()) {
      case 'pending_review':
        return 'Pending desk verification';
      case 'verified':
        return 'Desk verified';
      case 'rejected':
        return 'Verification rejected';
      default:
        return '';
    }
  }

  @override
  Widget build(BuildContext context) {
    final cs = Theme.of(context).colorScheme;
    return Scaffold(
      appBar: AppBar(
        leading: const TenantBackButton(),
        title: const Text('Attendance'),
      ),
      body: RefreshIndicator(
        onRefresh: _load,
        child: _loading
            ? const SkeletonList(cardCount: 4, height: 80)
            : _featureDisabled
                ? const FeatureDisabledWidget()
                : ListView(
                    padding: const EdgeInsets.all(16),
                    children: [
                      if (_error != null) ...[
                        ErrorBanner(message: _error!, onRetry: _load),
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
                                      ?.copyWith(fontWeight: FontWeight.w800)),
                              const SizedBox(height: 8),
                              if (_todayStatus == null)
                                const Text('Not checked in yet')
                              else if (_todayStatus == 'checked_in')
                                Text('Checked in',
                                    style: TextStyle(
                                        color: cs.primary,
                                        fontWeight: FontWeight.w700))
                              else if (_todayStatus == 'checked_out')
                                Text('Checked out',
                                    style: TextStyle(
                                        color: cs.onSurfaceVariant,
                                        fontWeight: FontWeight.w700))
                              else
                                Text(_todayStatus ?? '--'),
                              const SizedBox(height: 8),
                              Text(
                                'Location proof is asked only when the office requires it.',
                                textAlign: TextAlign.center,
                                style: Theme.of(context)
                                    .textTheme
                                    .bodySmall
                                    ?.copyWith(
                                      color: cs.onSurfaceVariant,
                                    ),
                              ),
                              const SizedBox(height: 12),
                              Row(
                                children: [
                                  Expanded(
                                    child: FilledButton(
                                      onPressed: _actionLoading ||
                                              (_todayStatus != null &&
                                                  _todayStatus != 'checked_out')
                                          ? null
                                          : _doCheckIn,
                                      child: _actionLoading
                                          ? const SizedBox(
                                              height: 18,
                                              width: 18,
                                              child: CircularProgressIndicator(
                                                  strokeWidth: 2),
                                            )
                                          : const Text('Check In'),
                                    ),
                                  ),
                                  const SizedBox(width: 12),
                                  Expanded(
                                    child: FilledButton.tonal(
                                      onPressed: _actionLoading ||
                                              _todayStatus != 'checked_in'
                                          ? null
                                          : _doCheckOut,
                                      child: _actionLoading
                                          ? const SizedBox(
                                              height: 18,
                                              width: 18,
                                              child: CircularProgressIndicator(
                                                  strokeWidth: 2),
                                            )
                                          : const Text('Check Out'),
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
                            onSelected: (_) => _setStatusFilter(null),
                          ),
                          ..._statusOptions.map((s) => ChoiceChip(
                                label: Text(s.replaceAll('_', ' ')),
                                selected: _statusFilter == s,
                                onSelected: (_) => _setStatusFilter(
                                  _statusFilter == s ? null : s,
                                ),
                              )),
                        ],
                      ),
                      const SizedBox(height: 8),
                      if (_records.isEmpty && _error == null)
                        EmptyState(
                          message: 'No attendance records',
                          hint: _statusFilter == null
                              ? 'Your check-in and check-out history will '
                                  'appear here.'
                              : 'No record matches this filter.',
                          actionLabel:
                              _statusFilter == null ? null : 'Show all records',
                          onAction: _statusFilter == null
                              ? null
                              : () => _setStatusFilter(null),
                        )
                      else ...[
                        ...groupAttendanceByMonth(_records)
                            .entries
                            .expand((entry) => [
                                  Padding(
                                    padding: const EdgeInsets.only(
                                        top: 12, bottom: 4),
                                    child: Text(formatMonthLabel(entry.key),
                                        style: Theme.of(context)
                                            .textTheme
                                            .titleSmall
                                            ?.copyWith(
                                                fontWeight: FontWeight.w800)),
                                  ),
                              ...entry.value.map((r) {
                                final times = attendanceDisplayTimes(r);
                                final nextDay = attendanceCheckoutIsNextDay(r)
                                    ? ' next day'
                                    : '';
                                return ListCard(
                                  title: formatDate(r['date']),
                                  subtitle:
                                      'In: ${times.checkIn != null ? formatTime(times.checkIn) : '--'}\nOut: ${times.checkOut != null ? formatTime(times.checkOut) : '--'}$nextDay${_verificationLabel(r).isEmpty ? '' : '\n${_verificationLabel(r)}'}',
                                  trailing: StatusChip(
                                      label: r['status']?.toString() ?? '--'),
                                );
                              }),
                            ]),
                        if (_records.isNotEmpty)
                          PaginationFooter(
                            loadedCount: _pageState.loadedCount,
                            totalCount: _pageState.totalCount,
                            hasMore: _pageState.hasMore,
                            isLoadingMore: _pageState.isLoadingMore,
                            error: _pageState.loadMoreError,
                            onLoadMore: _loadMore,
                          ),
                      ],
                    ],
                  ),
      ),
    );
  }
}
