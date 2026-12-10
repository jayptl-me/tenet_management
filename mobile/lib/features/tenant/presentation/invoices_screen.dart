import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../shared/widgets/portal_widgets.dart';
import '../providers/tenant_providers.dart';

class TenantInvoicesScreen extends ConsumerStatefulWidget {
  const TenantInvoicesScreen({super.key});

  @override
  ConsumerState<TenantInvoicesScreen> createState() => _TenantInvoicesScreenState();
}

class _TenantInvoicesScreenState extends ConsumerState<TenantInvoicesScreen> {
  String _statusFilter = '';

  double _remaining(Map<String, dynamic> inv) {
    final total = (inv['totalAmount'] as num?)?.toDouble() ?? 0;
    final paid = (inv['paidAmount'] as num?)?.toDouble() ?? 0;
    final balance = (inv['balance'] as num?)?.toDouble();
    return balance ?? (total - paid);
  }

  @override
  Widget build(BuildContext context) {
    final invoicesAsync = ref.watch(tenantInvoicesProvider);
    final rows = invoicesAsync.valueOrNull ?? const <Map<String, dynamic>>[];
    final loading = invoicesAsync.isLoading && !invoicesAsync.hasValue;
    final error = invoicesAsync.hasError
        ? invoicesAsync.error.toString().replaceFirst('Exception: ', '')
        : null;
    final visible = _statusFilter.isEmpty
        ? rows
        : rows
            .where((inv) => inv['status']?.toString() == _statusFilter)
            .toList();
    return Scaffold(
      appBar: AppBar(title: const Text('Invoices')),
      body: RefreshIndicator(
        onRefresh: () => ref.read(tenantInvoicesProvider.notifier).refresh(),
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            if (error != null) ErrorBanner(message: error),
            SingleChildScrollView(
              scrollDirection: Axis.horizontal,
              child: Row(
                children: [
                  for (final s in [
                    '',
                    'draft',
                    'sent',
                    'partial',
                    'paid',
                    'overdue',
                    'cancelled'
                  ])
                    Padding(
                      padding: const EdgeInsets.only(right: 8),
                      child: ChoiceChip(
                        label: Text(s.isEmpty ? 'All' : s.replaceAll('_', ' ')),
                        selected: _statusFilter == s,
                        onSelected: (_) =>
                            setState(() => _statusFilter = s),
                      ),
                    ),
                ],
              ),
            ),
            const SizedBox(height: 12),
            if (loading)
              const SkeletonList(count: 5)
            else if (visible.isEmpty)
              const EmptyState(message: 'No invoices found')
            else
              ...visible.map(
                (inv) {
                  final id = inv['_id']?.toString() ?? inv['id']?.toString() ?? '';
                  final due = _remaining(inv);
                  return ListCard(
                    title: inv['invoiceNumber']?.toString() ?? 'Invoice',
                    subtitle:
                        '${inv['month'] ?? ''} · ${formatMoney(inv['totalAmount'] as num?)}${due > 0.001 ? ' · due ${formatMoney(due)}' : ' · settled'}',
                    trailing: StatusChip(label: inv['status']?.toString() ?? '--'),
                    onTap: id.isNotEmpty
                        ? () => context.push('/tenant/invoices/$id')
                        : null,
                  );
                },
              ),
          ],
        ),
      ),
    );
  }
}
