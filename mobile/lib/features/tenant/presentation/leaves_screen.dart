import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../auth/providers/auth_provider.dart';
import '../../../core/network/api_exception.dart';
import '../../../core/network/paginated_response.dart';
import '../../../core/theme/app_theme.dart';
import '../../shared/widgets/pagination_footer.dart';
import '../../shared/widgets/portal_widgets.dart';
import 'home_screen.dart';
import '../../../core/utils/user_error_message.dart';
import '../../../core/widgets/toast.dart';

class TenantLeavesScreen extends ConsumerStatefulWidget {
  const TenantLeavesScreen({super.key});

  @override
  ConsumerState<TenantLeavesScreen> createState() => _TenantLeavesScreenState();
}

class _TenantLeavesScreenState extends ConsumerState<TenantLeavesScreen> {
  PaginatedListState<Map<String, dynamic>> _pageState =
      const PaginatedListState.initial();
  bool _loading = true;
  String? _error;
  bool _featureDisabled = false;
  String? _privacyError;
  String _privacy = 'hidden';
  bool _privacySaving = false;
  int _loadGeneration = 0;

  List<Map<String, dynamic>> get _leaves => _pageState.items;

  @override
  void initState() {
    super.initState();
    Future.microtask(_load);
  }

  Future<void> _load() async {
    final generation = ++_loadGeneration;
    setState(() {
      _loading = true;
      _error = null;
      _privacyError = null;
      _featureDisabled = false;
    });
    final repo = ref.read(tenantRepositoryProvider);
    String? leavesError;
    String? privacyError;
    var featureDisabled = false;
    final leavesFuture = () async {
      try {
        return await repo.myLeaves(page: 1);
      } catch (e) {
        leavesError = userErrorMessage(e);
        if (e is ApiException && e.isFeatureDisabled) featureDisabled = true;
        return const PaginatedResponse<Map<String, dynamic>>.empty();
      }
    }();
    final privacyFuture = () async {
      try {
        return await repo.myPrivacy();
      } catch (e) {
        privacyError = userErrorMessage(e);
        return _privacy;
      }
    }();
    final results = await Future.wait([leavesFuture, privacyFuture]);
    if (!mounted || generation != _loadGeneration) return;
    setState(() {
      _pageState = _pageState.withFirstPage(
        results[0] as PaginatedResponse<Map<String, dynamic>>,
      );
      _privacy = results[1] as String;
      _error = leavesError;
      _privacyError = privacyError;
      _featureDisabled = featureDisabled;
      _loading = false;
    });
  }

  Future<void> _loadMore() async {
    if (_loading || _pageState.isLoadingMore || !_pageState.hasMore) return;
    final generation = _loadGeneration;
    final nextPage = _pageState.nextPage;
    setState(() {
      _pageState = _pageState.startingLoadMore();
    });
    try {
      final response =
          await ref.read(tenantRepositoryProvider).myLeaves(page: nextPage);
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

  Future<void> _updatePrivacy(String value) async {
    if (_privacySaving || value == _privacy) return;
    setState(() => _privacySaving = true);
    try {
      final saved =
          await ref.read(tenantRepositoryProvider).updateMyPrivacy(value);
      if (!mounted) return;
      setState(() => _privacy = saved);
      Toast.show(
        context,
        'Guardian leave privacy updated',
        type: ToastType.success,
      );
    } catch (e) {
      if (!mounted) return;
      Toast.show(context, userErrorMessage(e), type: ToastType.error);
    } finally {
      if (mounted) setState(() => _privacySaving = false);
    }
  }

  String get _privacyDescription {
    switch (_privacy) {
      case 'dates_status':
        return 'Your guardian can see leave dates and status, but not your reason.';
      case 'full':
        return 'Your guardian can see leave dates, status and reason. Admin notes stay private.';
      default:
        return 'Your guardian cannot see your leave applications.';
    }
  }

  Future<void> _cancelLeave(String leaveId) async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Cancel leave?'),
        content: const Text(
          'Withdraw this pending leave application? You can apply again later.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: const Text('Keep'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(ctx, true),
            child: const Text('Cancel leave'),
          ),
        ],
      ),
    );
    if (confirmed != true || !mounted) return;
    try {
      await ref.read(tenantRepositoryProvider).cancelLeave(leaveId);
      if (!mounted) return;
      Toast.show(context, 'Leave cancelled', type: ToastType.success);
      await _load();
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = userErrorMessage(e);
      });
    }
  }

  Future<void> _showCreateDialog() async {
    final tenantId = await ref.read(authProvider.notifier).ensureTenantId();
    if (!mounted) return;
    if (tenantId == null || tenantId.isEmpty) {
      setState(() => _error = 'Tenant profile not linked. Contact admin.');
      return;
    }
    showModalBottomSheet(
      context: context,
      useRootNavigator: true,
      isScrollControlled: true,
      builder: (ctx) => _LeaveCreateSheet(
        tenantId: tenantId,
        onCreated: () {
          Navigator.pop(ctx);
          _load();
        },
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        leading: const TenantBackButton(),
        title: const Text('Leave Applications'),
      ),
      floatingActionButton: FloatingActionButton(
        onPressed: _featureDisabled ? null : _showCreateDialog,
        child: const Icon(Icons.add),
      ),
      body: RefreshIndicator(
        onRefresh: _load,
        child: _loading
            ? const SkeletonList(cardCount: 4, height: 85)
            : _featureDisabled
                ? const FeatureDisabledWidget()
                : ListView(
                    padding: const EdgeInsets.all(16),
                    children: [
                      if (_error != null) ...[
                        ErrorBanner(message: _error!, onRetry: _load),
                        const SizedBox(height: 12),
                      ],
                      if (_privacyError != null && _error == null) ...[
                        const ErrorBanner(
                          message:
                              'Guardian privacy preference could not be loaded. Leave applications remain available.',
                        ),
                        const SizedBox(height: 12),
                      ],
                      Card(
                        child: Padding(
                          padding: const EdgeInsets.all(14),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                'Guardian leave privacy',
                                style: Theme.of(context)
                                    .textTheme
                                    .titleSmall
                                    ?.copyWith(fontWeight: FontWeight.w800),
                              ),
                              const SizedBox(height: 6),
                              Text(
                                '$_privacyDescription This choice applies to adult residents. Minor ward leave visibility is controlled by the PG for guardian safety.',
                                style: Theme.of(context).textTheme.bodySmall,
                              ),
                              const SizedBox(height: 10),
                              DropdownButtonFormField<String>(
                                initialValue: _privacy,
                                decoration: const InputDecoration(
                                  labelText:
                                      'Share leave details with guardian',
                                  border: OutlineInputBorder(),
                                ),
                                items: const [
                                  DropdownMenuItem(
                                    value: 'hidden',
                                    child: Text('Do not share'),
                                  ),
                                  DropdownMenuItem(
                                    value: 'dates_status',
                                    child: Text('Dates and status only'),
                                  ),
                                  DropdownMenuItem(
                                    value: 'full',
                                    child: Text('Dates, status and reason'),
                                  ),
                                ],
                                onChanged: _privacySaving
                                    ? null
                                    : (value) {
                                        if (value != null) {
                                          _updatePrivacy(value);
                                        }
                                      },
                              ),
                            ],
                          ),
                        ),
                      ),
                      const SizedBox(height: 12),
                      if (_leaves.isEmpty && _error == null)
                        EmptyState(
                          message: 'No leave applications',
                          hint: 'Apply for leave and the manager will decide '
                              'on it. You will get a notification with the '
                              'reason.',
                          actionLabel: 'Apply for leave',
                          onAction: _showCreateDialog,
                        )
                      else
                        ..._leaves.map((l) {
                          final status = l['status']?.toString() ?? '--';
                          final id = (l['_id'] ?? l['id'])?.toString() ?? '';
                          final pending = status == 'pending';
                          final reason = (l['reason']?.toString() ?? '').trim();
                          final adminNotes =
                              (l['adminNotes']?.toString() ?? '').trim();
                          return ListCard(
                            title:
                                '${formatDate(l['fromDate'] ?? l['startDate'])} - ${formatDate(l['toDate'] ?? l['endDate'])}',
                            subtitle: reason.isEmpty ? null : reason,
                            subtitleWidget: adminNotes.isEmpty
                                ? null
                                : _LeaveSubtitle(
                                    reason: reason,
                                    adminNotes: adminNotes,
                                    status: status,
                                  ),
                            trailing: Row(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                StatusChip(label: status),
                                if (pending && id.isNotEmpty) ...[
                                  const SizedBox(width: 4),
                                  TextButton(
                                    onPressed: () => _cancelLeave(id),
                                    child: const Text('Cancel'),
                                  ),
                                ],
                              ],
                            ),
                          );
                        }),
                      if (_leaves.isNotEmpty)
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

/// The body of a leave application row: the resident's own reason and the
/// manager's decision note.
///
/// The API returns `adminNotes` on the leave map. Without this the resident
/// sees "rejected" and nothing else, which is a dead end: they cannot tell
/// why the decision was made.
class _LeaveSubtitle extends StatelessWidget {
  const _LeaveSubtitle({
    required this.reason,
    required this.adminNotes,
    required this.status,
  });

  final String reason;
  final String adminNotes;
  final String status;

  @override
  Widget build(BuildContext context) {
    final rejected = status.toLowerCase() == 'rejected';
    final warning = AppTheme.warningBannerColors(context);
    final danger = AppTheme.dangerBannerColors(context);
    final bg = rejected ? danger.bg : warning.bg;
    final fg = rejected ? danger.text : warning.text;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      mainAxisSize: MainAxisSize.min,
      children: [
        if (reason.isNotEmpty) Text(reason),
        if (reason.isNotEmpty) const SizedBox(height: 8),
        Container(
          width: double.infinity,
          padding: const EdgeInsets.all(10),
          decoration: BoxDecoration(
            color: bg,
            borderRadius: BorderRadius.circular(10),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            mainAxisSize: MainAxisSize.min,
            children: [
              Row(
                children: [
                  Icon(Icons.info_outline, size: 16, color: fg),
                  const SizedBox(width: 6),
                  Text(
                    rejected ? 'Reason for rejection' : 'Manager note',
                    style: TextStyle(
                      color: fg,
                      fontWeight: FontWeight.w800,
                      fontSize: 12,
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 4),
              Text(
                adminNotes,
                style: TextStyle(color: fg, fontSize: 13, height: 1.4),
              ),
            ],
          ),
        ),
      ],
    );
  }
}

class _LeaveCreateSheet extends ConsumerStatefulWidget {
  const _LeaveCreateSheet({required this.tenantId, required this.onCreated});

  final String tenantId;
  final VoidCallback onCreated;

  @override
  ConsumerState<_LeaveCreateSheet> createState() => _LeaveCreateSheetState();
}

class _LeaveCreateSheetState extends ConsumerState<_LeaveCreateSheet> {
  final _formKey = GlobalKey<FormState>();
  final _reason = TextEditingController();
  DateTime _from = DateTime.now();
  DateTime _to = DateTime.now().add(const Duration(days: 1));
  bool _submitting = false;
  String? _error;

  @override
  void dispose() {
    _reason.dispose();
    super.dispose();
  }

  String _fmt(DateTime d) =>
      '${d.year}-${d.month.toString().padLeft(2, '0')}-${d.day.toString().padLeft(2, '0')}';

  Future<void> _submit() async {
    if (!_formKey.currentState!.validate()) return;
    var tenantId = widget.tenantId;
    if (tenantId.isEmpty) {
      final healed = await ref.read(authProvider.notifier).ensureTenantId();
      if (healed == null || healed.isEmpty) {
        setState(() => _error = 'Tenant profile not linked. Contact admin.');
        return;
      }
      tenantId = healed;
    }
    setState(() {
      _submitting = true;
      _error = null;
    });
    try {
      await ref.read(tenantRepositoryProvider).createLeave(
            tenantId: tenantId,
            fromDate: _fmt(_from),
            toDate: _fmt(_to),
            reason: _reason.text.trim(),
          );
      widget.onCreated();
    } catch (e) {
      setState(() => _error = userErrorMessage(e));
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return PortalSheetBody(
      top: 20,
      child: SingleChildScrollView(
        child: Form(
          key: _formKey,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text('New Leave Application',
                  style: Theme.of(context)
                      .textTheme
                      .titleMedium
                      ?.copyWith(fontWeight: FontWeight.w800)),
              const SizedBox(height: 16),
              if (_error != null) ...[
                ErrorBanner(message: _error!),
                const SizedBox(height: 12),
              ],
              ListTile(
                contentPadding: EdgeInsets.zero,
                title: Text('From: ${formatDate(_from)}'),
                trailing: const Icon(Icons.calendar_today),
                onTap: () async {
                  final d = await showDatePicker(
                    context: context,
                    firstDate: DateTime.now(),
                    lastDate: DateTime.now().add(const Duration(days: 90)),
                    initialDate: _from,
                  );
                  if (d != null) setState(() => _from = d);
                },
              ),
              ListTile(
                contentPadding: EdgeInsets.zero,
                title: Text('To: ${formatDate(_to)}'),
                trailing: const Icon(Icons.calendar_today),
                onTap: () async {
                  final d = await showDatePicker(
                    context: context,
                    firstDate: _from,
                    lastDate: DateTime.now().add(const Duration(days: 90)),
                    initialDate: _to,
                  );
                  if (d != null) setState(() => _to = d);
                },
              ),
              const SizedBox(height: 4),
              Align(
                alignment: Alignment.centerLeft,
                child: Text(
                  (() {
                    final days = _to.difference(_from).inDays + 1;
                    return days <= 0
                        ? 'End date must be on or after start date'
                        : '$days day${days == 1 ? '' : 's'} inclusive';
                  })(),
                  style: TextStyle(
                    color: AppTheme.mutedFor(context),
                    fontWeight: FontWeight.w600,
                    fontSize: 12,
                  ),
                ),
              ),
              const SizedBox(height: 12),
              TextFormField(
                controller: _reason,
                maxLines: 3,
                decoration: const InputDecoration(labelText: 'Reason'),
                validator: (v) =>
                    v == null || v.trim().isEmpty ? 'Reason required' : null,
              ),
              const SizedBox(height: 16),
              FilledButton(
                onPressed: _submitting ? null : _submit,
                child: Text(_submitting ? 'Submitting...' : 'Submit'),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
