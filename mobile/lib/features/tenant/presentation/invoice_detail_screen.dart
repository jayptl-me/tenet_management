import 'package:flutter/foundation.dart';
import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/network/api_exception.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/network/open_bytes.dart';
import '../../../core/network/open_bytes_web_stub.dart'
    if (dart.library.js_interop) '../../../core/network/open_bytes_web.dart';
import '../../shared/widgets/portal_info_widgets.dart';
import '../../shared/widgets/portal_widgets.dart';
import 'home_screen.dart';
import '../../../core/utils/user_error_message.dart';
import '../../../core/widgets/toast.dart';

class TenantInvoiceDetailScreen extends ConsumerStatefulWidget {
  const TenantInvoiceDetailScreen({super.key, required this.invoiceId});

  final String invoiceId;

  @override
  ConsumerState<TenantInvoiceDetailScreen> createState() =>
      _TenantInvoiceDetailScreenState();
}

class _TenantInvoiceDetailScreenState
    extends ConsumerState<TenantInvoiceDetailScreen> {
  Map<String, dynamic>? _invoice;
  Map<String, dynamic>? _electricityReading;
  bool _electricityError = false;
  bool _loading = true;
  String? _error;
  bool _pdfLoading = false;
  bool _permissionDenied = false;

  @override
  void initState() {
    super.initState();
    Future.microtask(_load);
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
      _permissionDenied = false;
    });
    try {
      final data = await ref
          .read(tenantRepositoryProvider)
          .invoiceDetail(widget.invoiceId);
      Map<String, dynamic>? elecReading;
      var elecError = false;
      final rawMonth = data?['month']?.toString();
      if (rawMonth != null && rawMonth.isNotEmpty) {
        try {
          final elecData = await ref
              .read(tenantRepositoryProvider)
              .myElectricityReadings(month: rawMonth);
          final readings = elecData?['readings'];
          if (readings is List &&
              readings.isNotEmpty &&
              readings.first is Map) {
            elecReading = Map<String, dynamic>.from(readings.first as Map);
          }
        } catch (_) {
          elecError = true;
        }
      }
      if (!mounted) return;
      setState(() {
        _invoice = data;
        _electricityReading = elecReading;
        _electricityError = elecError;
        _loading = false;
        if (data == null) {
          _error = 'Invoice not found.';
        }
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = userErrorMessage(e);
        _permissionDenied = e is ApiException && e.statusCode == 403;
        _loading = false;
      });
    }
  }

  Future<void> _openPdf() async {
    setState(() => _pdfLoading = true);
    try {
      final bytes = await ref
          .read(tenantRepositoryProvider)
          .invoicePdfBytes(widget.invoiceId);
      final number = _invoice?['invoiceNumber']?.toString() ?? widget.invoiceId;
      final fileName = 'invoice-$number.pdf';
      if (kIsWeb) {
        openBytesOnWeb(bytes: bytes, fileName: fileName);
      } else {
        final path = await openOrSaveBytes(bytes: bytes, fileName: fileName);
        if (!mounted) return;
        Toast.show(context, 'PDF saved: $path', type: ToastType.success);
      }
    } catch (e) {
      if (!mounted) return;
      Toast.show(context, userErrorMessage(e), type: ToastType.error);
    } finally {
      if (mounted) setState(() => _pdfLoading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        leading: const TenantBackButton(),
        title: const Text('Invoice'),
        actions: [
          IconButton(
            tooltip: 'Download PDF',
            onPressed: _loading || _pdfLoading ? null : _openPdf,
            icon: _pdfLoading
                ? const SizedBox(
                    width: 20,
                    height: 20,
                    child: CircularProgressIndicator(strokeWidth: 2),
                  )
                : const Icon(Icons.picture_as_pdf_outlined),
          ),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: _load,
        child: _loading
            ? const SkeletonList(cardCount: 3, height: 110)
            : ListView(
                padding: const EdgeInsets.all(16),
                children: [
                  if (_error != null) ...[
                    if (_permissionDenied)
                      PermissionDeniedPanel(
                        message: _error!,
                        backLabel: 'Back to invoices',
                        onBack: () => context.go('/tenant/invoices'),
                      )
                    else
                      ErrorBanner(message: _error!, onRetry: _load),
                    const SizedBox(height: 12),
                  ],
                  if (_electricityError) ...[
                    Card(
                      child: Padding(
                        padding: const EdgeInsets.all(12),
                        child: Text(
                          'Electricity meter breakdown could not be loaded. The invoice amounts remain available.',
                          style: TextStyle(
                            color: Theme.of(context).colorScheme.error,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                      ),
                    ),
                    const SizedBox(height: 12),
                  ],
                  if (_invoice != null) ...[
                    _buildContent(context, _invoice!),
                    if (_needsPayment(_invoice!)) ...[
                      const SizedBox(height: 16),
                      FilledButton.icon(
                        onPressed: () => context.go(
                          '/tenant/payments?invoiceId=${Uri.encodeComponent(widget.invoiceId)}',
                        ),
                        icon: const Icon(Icons.payments_outlined),
                        label: const Text('Pay / Submit UTR'),
                      ),
                    ] else if (_invoice!['status'] == 'paid') ...[
                      const SizedBox(height: 16),
                      OutlinedButton.icon(
                        onPressed: () => context.go('/tenant/payments'),
                        icon: const Icon(Icons.receipt_outlined),
                        label: const Text('View payment receipts'),
                      ),
                    ],
                    const SizedBox(height: 12),
                    FilledButton.tonalIcon(
                      onPressed: _pdfLoading ? null : _openPdf,
                      icon: _pdfLoading
                          ? const SizedBox(
                              width: 18,
                              height: 18,
                              child: CircularProgressIndicator(strokeWidth: 2),
                            )
                          : const Icon(Icons.download_outlined),
                      label: Text(
                        _pdfLoading ? 'Preparing PDF...' : 'Download PDF',
                      ),
                    ),
                  ],
                ],
              ),
      ),
    );
  }

  bool _needsPayment(Map<String, dynamic> inv) {
    final status = (inv['status']?.toString() ?? '').toLowerCase();
    if (status == 'paid' || status == 'cancelled') return false;
    final rawBalance = inv['balance'];
    // A null balance is an unknown total: the amount is still outstanding,
    // never settled, so the resident must still be able to pay.
    if (rawBalance == null) return true;
    final balance = (rawBalance as num?) ?? 0;
    return balance > 0 ||
        status == 'unpaid' ||
        status == 'partial' ||
        status == 'overdue';
  }

  Widget _buildContent(BuildContext context, Map<String, dynamic> inv) {
    final lineItems = inv['lineItems'] as List?;
    final payments = (inv['payments'] as List?)
        ?.where((payment) => payment is Map && payment['status'] != 'pending')
        .toList();
    final cs = Theme.of(context).colorScheme;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Card(
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Expanded(
                      child: Text(
                        inv['invoiceNumber']?.toString() ?? 'Invoice',
                        style: Theme.of(context)
                            .textTheme
                            .titleLarge
                            ?.copyWith(fontWeight: FontWeight.w800),
                      ),
                    ),
                    StatusChip(label: inv['status']?.toString() ?? '--'),
                  ],
                ),
                const SizedBox(height: 8),
                PortalKeyValueRow(
                  label: 'Month',
                  value: formatMonthLabel(inv['month']),
                  labelFontSize: 14,
                  labelFontWeight: null,
                  flexibleValue: false,
                ),
                PortalKeyValueRow(
                  label: 'Due date',
                  value: formatDate(inv['dueDate']),
                  labelFontSize: 14,
                  labelFontWeight: null,
                  flexibleValue: false,
                ),
              ],
            ),
          ),
        ),
        const SizedBox(height: 16),
        Builder(builder: (context) {
          final t = inv['tenantId'];
          if (t is! Map) return const SizedBox.shrink();
          final user = t['userId'];
          final room = t['roomId'];
          final name = user is Map ? (user['name']?.toString() ?? '') : '';
          final roomNo =
              room is Map ? (room['roomNumber']?.toString() ?? '') : '';
          final bed = t['bedId']?.toString() ?? '';
          if (name.isEmpty && roomNo.isEmpty) {
            return const SizedBox.shrink();
          }
          return Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const PortalSectionTitle('Billed Resident'),
              Card(
                child: Padding(
                  padding: const EdgeInsets.all(16),
                  child: Column(
                    children: [
                      if (name.isNotEmpty)
                        PortalKeyValueRow(
                          label: 'Tenant',
                          value: name,
                          labelFontSize: 14,
                          labelFontWeight: null,
                          flexibleValue: false,
                        ),
                      if (roomNo.isNotEmpty)
                        PortalKeyValueRow(
                          label: 'Room',
                          value:
                              bed.isNotEmpty ? '$roomNo · Bed $bed' : roomNo,
                          labelFontSize: 14,
                          labelFontWeight: null,
                          flexibleValue: false,
                        ),
                    ],
                  ),
                ),
              ),
              const SizedBox(height: 16),
            ],
          );
        }),
        const PortalSectionTitle('Line Items'),
        Card(
          child: Column(
            children: [
              if (lineItems == null || lineItems.isEmpty) ...[
                const ListTile(title: Text('No line items')),
                const Divider(height: 1),
                ListTile(
                  dense: true,
                  title: const Text('Rent',
                      style: TextStyle(fontWeight: FontWeight.w600)),
                  trailing: Text(formatMoney(inv['rentAmount'] as num?)),
                ),
                ListTile(
                  dense: true,
                  title: const Text('Electricity',
                      style: TextStyle(fontWeight: FontWeight.w600)),
                  trailing: Text(formatMoney(inv['electricityAmount'] as num?)),
                ),
                ListTile(
                  dense: true,
                  title: const Text('Other charges',
                      style: TextStyle(fontWeight: FontWeight.w600)),
                  trailing: Text(formatMoney(inv['otherCharges'] as num?)),
                ),
              ] else
                ...lineItems.map((item) {
                  final m = item is Map ? Map<String, dynamic>.from(item) : {};
                  return ListTile(
                    dense: true,
                    title: Text(humanizeMonthText(m['description'])),
                    trailing: Text(formatMoney(m['amount'] as num?),
                        style: const TextStyle(fontWeight: FontWeight.w700)),
                  );
                }),
            ],
          ),
        ),
        const SizedBox(height: 16),
        Card(
          color: cs.primaryContainer,
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              children: [
                PortalKeyValueRow(
                  label: 'Total amount',
                  value: formatMoney(inv['totalAmount'] as num?),
                  labelFontSize: 14,
                  labelFontWeight: null,
                  flexibleValue: false,
                ),
                PortalKeyValueRow(
                  label: 'Paid amount',
                  value: formatMoney(inv['paidAmount'] as num?),
                  labelFontSize: 14,
                  labelFontWeight: null,
                  flexibleValue: false,
                ),
                PortalKeyValueRow(
                  label: 'Balance',
                  value: invoiceBalanceText(inv),
                  labelFontSize: 14,
                  labelFontWeight: null,
                  flexibleValue: false,
                ),
              ],
            ),
          ),
        ),
        if (_electricityReading != null) ...[
          const SizedBox(height: 16),
          const PortalSectionTitle('Electricity Meter Breakdown'),
          Card(
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Icon(
                        Icons.bolt,
                        color: Theme.of(context).brightness == Brightness.dark
                            ? AppTheme.warningDark
                            : AppTheme.warning,
                        size: 20,
                      ),
                      const SizedBox(width: 8),
                      Text(
                        'Meter Readings (${formatMonthLabel(_electricityReading!['month'])})',
                        style: const TextStyle(fontWeight: FontWeight.w700),
                      ),
                    ],
                  ),
                  const Divider(height: 16),
                  PortalKeyValueRow(
                    label: 'Previous reading',
                    value:
                        '${_electricityReading!['previousReading'] ?? '--'} kWh',
                    labelFontSize: 14,
                    labelFontWeight: null,
                    flexibleValue: false,
                  ),
                  PortalKeyValueRow(
                    label: 'Current reading',
                    value:
                        '${_electricityReading!['currentReading'] ?? '--'} kWh',
                    labelFontSize: 14,
                    labelFontWeight: null,
                    flexibleValue: false,
                  ),
                  PortalKeyValueRow(
                    label: 'Units consumed',
                    value:
                        '${_electricityReading!['unitsConsumed'] ?? '--'} units',
                    labelFontSize: 14,
                    labelFontWeight: null,
                    flexibleValue: false,
                  ),
                  PortalKeyValueRow(
                    label: 'Rate per unit',
                    value:
                        formatMoney(_electricityReading!['ratePerUnit'] as num?),
                    labelFontSize: 14,
                    labelFontWeight: null,
                    flexibleValue: false,
                  ),
                  PortalKeyValueRow(
                    label: 'Room total',
                    value: formatMoney(
                      _electricityReading!['roomTotalAmount'] as num?,
                    ),
                    labelFontSize: 14,
                    labelFontWeight: null,
                    flexibleValue: false,
                  ),
                  PortalKeyValueRow(
                    label: 'Room occupants',
                    value: '${_electricityReading!['occupantCount'] ?? 1}',
                    labelFontSize: 14,
                    labelFontWeight: null,
                    flexibleValue: false,
                  ),
                  const Divider(height: 16),
                  PortalKeyValueRow(
                    label: 'Your calculated share',
                    value:
                        formatMoney(_electricityReading!['tenantShare'] as num?),
                    labelFontSize: 14,
                    labelFontWeight: null,
                    flexibleValue: false,
                  ),
                  if (((_electricityReading!['variance'] as num?)?.abs() ?? 0) >
                      0.5) ...[
                    const Divider(height: 16),
                    PortalKeyValueRow(
                      label: 'Bill variance',
                      value:
                          formatMoney(_electricityReading!['variance'] as num?),
                      labelFontSize: 14,
                      labelFontWeight: null,
                      flexibleValue: false,
                    ),
                    if (((_electricityReading!['varianceReason']?.toString() ??
                            '')
                        .isNotEmpty))
                      Padding(
                        padding: const EdgeInsets.only(top: 4),
                        child: Text(
                          _electricityReading!['varianceReason'].toString(),
                          style: TextStyle(
                              fontSize: 12,
                              color: AppTheme.mutedFor(context),
                              height: 1.4),
                        ),
                      ),
                  ],
                ],
              ),
            ),
          ),
        ],
        if (payments != null && payments.isNotEmpty) ...[
          const SizedBox(height: 16),
          const PortalSectionTitle('Payment History'),
          ...payments.map((p) {
            final m = p is Map ? Map<String, dynamic>.from(p) : {};
            return ListCard(
              title: formatMoney(m['amount'] as num?),
              subtitle:
                  '${formatDate(m['paidAt'] ?? m['createdAt'])} - ${humanStatusLabel(m['status'])}',
              trailing: StatusChip(label: m['status']?.toString() ?? '--'),
            );
          }),
        ],
      ],
    );
  }
}
