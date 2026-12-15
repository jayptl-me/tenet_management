import 'package:material_ui/material_ui.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/theme/app_theme.dart';
import '../../shared/widgets/portal_widgets.dart';
import 'visitor_home_screen.dart';
import '../../../core/utils/user_error_message.dart';
import '../../../core/widgets/toast.dart';

class VisitorStatusScreen extends ConsumerStatefulWidget {
  const VisitorStatusScreen({super.key, this.visitorId});

  final String? visitorId;

  @override
  ConsumerState<VisitorStatusScreen> createState() =>
      _VisitorStatusScreenState();
}

class _VisitorStatusScreenState extends ConsumerState<VisitorStatusScreen> {
  final _idController = TextEditingController();
  Map<String, dynamic>? _visitor;
  bool _loading = false;
  String? _error;
  bool _actionLoading = false;

  @override
  void initState() {
    super.initState();
    final id = widget.visitorId;
    if (id != null && id.isNotEmpty) {
      _idController.text = id;
      Future.microtask(() => _load(id));
    }
  }

  @override
  void didUpdateWidget(covariant VisitorStatusScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.visitorId != null &&
        widget.visitorId!.isNotEmpty &&
        widget.visitorId != oldWidget.visitorId) {
      _idController.text = widget.visitorId!;
      _load(widget.visitorId!);
    }
  }

  @override
  void dispose() {
    _idController.dispose();
    super.dispose();
  }

  Future<void> _load(String id) async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final data = await ref.read(visitorRepositoryProvider).getById(id);
      if (!mounted) return;
      setState(() {
        _visitor = data;
        _loading = false;
        if (data.isEmpty) {
          _error = 'Visitor not found.';
        }
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = userErrorMessage(e);
        _loading = false;
        _visitor = null;
      });
    }
  }

  Future<void> _action(String action) async {
    final id = _visitor?['_id']?.toString() ?? _idController.text.trim();
    if (id.isEmpty) return;
    setState(() {
      _actionLoading = true;
      _error = null;
    });
    try {
      final repo = ref.read(visitorRepositoryProvider);
      if (action == 'arrive') {
        await repo.markArrive(id);
      } else if (action == 'depart') {
        await repo.markDepart(id);
      } else if (action == 'cancel') {
        await repo.cancel(id);
      }
      await _load(id);
      if (mounted) {
        Toast.show(
          context,
          action == 'arrive'
              ? 'Visitor marked as arrived'
              : action == 'depart'
                  ? 'Visitor marked as departed'
                  : 'Visitor pass cancelled',
          type: ToastType.success,
        );
      }
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = userErrorMessage(e));
    } finally {
      if (mounted) setState(() => _actionLoading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final cs = Theme.of(context).colorScheme;
    final status = _visitor?['status']?.toString() ?? '';
    final name = _visitor?['visitorName']?.toString() ??
        _visitor?['name']?.toString() ??
        'Visitor';
    final id = _visitor?['_id']?.toString() ?? widget.visitorId ?? '';
    final passCode = id.length > 6
        ? id.substring(id.length - 6).toUpperCase()
        : id.toUpperCase();
    final tenant = _visitor?['tenant'] is Map
        ? _visitor!['tenant'] as Map
        : (_visitor?['tenantId'] is Map ? _visitor!['tenantId'] as Map : null);
    final hostName =
        tenant?['user'] is Map ? tenant!['user']['name']?.toString() : null;
    final hostRoom = tenant?['room'] is Map
        ? tenant!['room']['roomNumber']?.toString()
        : null;

    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            Text(
              'Visitor Pass & Status',
              style: Theme.of(context)
                  .textTheme
                  .titleLarge
                  ?.copyWith(fontWeight: FontWeight.w800),
            ),
            OutlinedButton.icon(
              onPressed: () => context.go('/visitor'),
              icon: const Icon(Icons.people_outline, size: 16),
              label: const Text('All visitors'),
            ),
          ],
        ),
        const SizedBox(height: 12),
        TextField(
          controller: _idController,
          decoration: const InputDecoration(
            labelText: 'Visitor ID',
            hintText: 'Paste visitor record ID',
            prefixIcon: Icon(Icons.tag, size: 18),
          ),
        ),
        const SizedBox(height: 8),
        Align(
          alignment: Alignment.centerRight,
          child: FilledButton(
            style: FilledButton.styleFrom(
              minimumSize: const Size(112, 38),
              padding: const EdgeInsets.symmetric(horizontal: 18),
            ),
            onPressed: _loading
                ? null
                : () {
                    final inputId = _idController.text.trim();
                    if (inputId.isEmpty) return;
                    if (inputId != widget.visitorId) {
                      context.go('/visitor/status?id=$inputId');
                    } else {
                      _load(inputId);
                    }
                  },
            child: const Text('Load'),
          ),
        ),
        const SizedBox(height: 16),
        if (_error != null) ...[
          ErrorBanner(
            message: _error!,
            onRetry: () {
              final id = _idController.text.trim();
              if (id.isEmpty) return;
              _load(id);
            },
          ),
          const SizedBox(height: 12),
        ],
        if (_loading) const SkeletonBlock(height: 240),
        if (!_loading && _visitor != null && _visitor!.isNotEmpty) ...[
          // Digital Gate Pass Card
          Card(
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(16),
              side: BorderSide(
                color: cs.primary.withValues(alpha: 0.3),
                width: 1.5,
              ),
            ),
            child: Padding(
              padding: const EdgeInsets.all(20),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  // Pass Header
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Row(
                        children: [
                          Icon(Icons.badge_outlined,
                              color: cs.primary, size: 20),
                          const SizedBox(width: 6),
                          Text(
                            'DIGITAL VISITOR PASS',
                            style: TextStyle(
                              fontSize: 12,
                              fontWeight: FontWeight.w900,
                              letterSpacing: 1.1,
                              color: AppTheme.tokensOf(context).muted,
                            ),
                          ),
                        ],
                      ),
                      Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          if (passCode.isNotEmpty)
                            Container(
                              padding: const EdgeInsets.symmetric(
                                  horizontal: 8, vertical: 3),
                              decoration: BoxDecoration(
                                color: cs.surfaceContainerHighest,
                                borderRadius: BorderRadius.circular(6),
                              ),
                              child: Text(
                                '#$passCode',
                                style: const TextStyle(
                                  fontFamily: 'monospace',
                                  fontWeight: FontWeight.w800,
                                  fontSize: 12,
                                ),
                              ),
                            ),
                          const SizedBox(width: 6),
                          IconButton(
                            icon: const Icon(Icons.copy, size: 16),
                            padding: EdgeInsets.zero,
                            constraints: const BoxConstraints(),
                            tooltip: 'Copy pass details',
                            onPressed: () {
                              final text =
                                  'TENET VISITOR PASS\nPass Code: #$passCode\nVisitor: $name\nPhone: ${_visitor?['visitorPhone'] ?? _visitor?['phone'] ?? '--'}\nPurpose: ${_visitor?['purpose'] ?? 'Visit'}\nHost: ${hostName ?? 'Tenant'}${hostRoom != null ? ' (Room $hostRoom)' : ''}\nStatus: ${status.toUpperCase()}';
                              Clipboard.setData(ClipboardData(text: text));
                              Toast.show(
                                context,
                                'Visitor pass copied to clipboard',
                                type: ToastType.success,
                              );
                            },
                          ),
                        ],
                      ),
                    ],
                  ),
                  const Divider(height: 24),
                  Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      CircleAvatar(
                        radius: 24,
                        backgroundColor: cs.primary.withValues(alpha: 0.12),
                        child: Text(
                          name.isNotEmpty ? name[0].toUpperCase() : 'V',
                          style: TextStyle(
                            fontSize: 20,
                            fontWeight: FontWeight.w900,
                            color: cs.primary,
                          ),
                        ),
                      ),
                      const SizedBox(width: 14),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              name,
                              style: Theme.of(context)
                                  .textTheme
                                  .titleLarge
                                  ?.copyWith(fontWeight: FontWeight.w900),
                            ),
                            const SizedBox(height: 2),
                            Text(
                              _visitor?['visitorPhone']?.toString() ??
                                  _visitor?['phone']?.toString() ??
                                  '—',
                              style: TextStyle(
                                color: cs.onSurfaceVariant,
                                fontWeight: FontWeight.w600,
                              ),
                            ),
                          ],
                        ),
                      ),
                      StatusChip(label: status),
                    ],
                  ),
                  const SizedBox(height: 16),
                  Container(
                    padding: const EdgeInsets.all(12),
                    decoration: BoxDecoration(
                      color: cs.surfaceContainerHighest.withValues(alpha: 0.4),
                      borderRadius: BorderRadius.circular(10),
                    ),
                    child: Column(
                      children: [
                        _passRow('Purpose',
                            _visitor?['purpose']?.toString() ?? 'Visit'),
                        _passRow('Expected Arrival',
                            formatDate(_visitor?['expectedArrival'])),
                        if (_visitor?['actualArrival'] != null)
                          _passRow('Checked In',
                              formatDate(_visitor?['actualArrival'])),
                        if (_visitor?['actualDeparture'] != null)
                          _passRow('Checked Out',
                              formatDate(_visitor?['actualDeparture'])),
                        if (hostName != null || hostRoom != null)
                          _passRow(
                            'Host Resident',
                            '${hostName ?? 'Tenant'}${hostRoom != null ? ' (Room $hostRoom)' : ''}',
                          ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 16),
                  // Lifecycle actions
                  if (status == 'expected') ...[
                    Container(
                      padding: const EdgeInsets.all(12),
                      decoration: BoxDecoration(
                        color: Theme.of(context)
                            .colorScheme
                            .surfaceContainerHighest
                            .withValues(alpha: 0.45),
                        borderRadius: BorderRadius.circular(12),
                      ),
                      child: const Text(
                        'The front desk or PG manager will mark arrival and departure after verifying this pass.',
                        style: TextStyle(fontWeight: FontWeight.w600),
                      ),
                    ),
                    const SizedBox(height: 10),
                    Align(
                      alignment: Alignment.centerLeft,
                      child: OutlinedButton.icon(
                        style: OutlinedButton.styleFrom(
                          minimumSize: const Size(156, 38),
                          padding: const EdgeInsets.symmetric(horizontal: 14),
                        ),
                        onPressed:
                            _actionLoading ? null : () => _action('cancel'),
                        icon: const Icon(Icons.cancel_outlined),
                        label: Text(
                            _actionLoading ? 'Cancelling...' : 'Cancel pass'),
                      ),
                    ),
                  ],
                  if (status == 'arrived')
                    Container(
                      padding: const EdgeInsets.all(12),
                      decoration: BoxDecoration(
                        color: Theme.of(context)
                            .colorScheme
                            .surfaceContainerHighest
                            .withValues(alpha: 0.45),
                        borderRadius: BorderRadius.circular(12),
                      ),
                      child: const Text(
                        'This visitor is on premises. The front desk or PG manager will mark departure.',
                        style: TextStyle(fontWeight: FontWeight.w600),
                      ),
                    ),
                  if (status == 'departed' || status == 'cancelled')
                    Container(
                      padding: const EdgeInsets.all(12),
                      decoration: BoxDecoration(
                        color: Theme.of(context)
                            .colorScheme
                            .surfaceContainerHighest
                            .withValues(alpha: 0.45),
                        borderRadius: BorderRadius.circular(12),
                      ),
                      child: Text(
                        status == 'departed'
                            ? 'This visit is complete. Arrival and departure were verified by the front desk or PG manager.'
                            : 'This visitor pass is cancelled. Contact the PG manager if this was a mistake.',
                        style: const TextStyle(fontWeight: FontWeight.w600),
                      ),
                    ),
                ],
              ),
            ),
          ),
          const SizedBox(height: 16),
          Center(
            child: TextButton.icon(
              onPressed: () => context.go('/visitor/register'),
              icon: const Icon(Icons.person_add_alt_1_outlined),
              label: const Text('Register another visitor'),
            ),
          ),
        ],
      ],
    );
  }

  Widget _passRow(String label, String value) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 4),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Text(
            label,
            style: TextStyle(
              fontSize: 13,
              color: AppTheme.tokensOf(context).muted,
              fontWeight: FontWeight.w600,
            ),
          ),
          Flexible(
            child: Text(
              value,
              textAlign: TextAlign.end,
              style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13),
            ),
          ),
        ],
      ),
    );
  }
}
