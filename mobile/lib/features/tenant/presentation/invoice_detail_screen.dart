import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../../core/network/api_exception.dart';
import '../../../core/network/open_bytes.dart';
import '../../../core/network/open_bytes_web.dart'
    if (dart.library.io) '../../../core/network/open_bytes_web_stub.dart';
import '../../shared/widgets/portal_widgets.dart';
import '../data/tenant_repository.dart';
import '../models/electricity.dart';
import '../models/invoice.dart';

class TenantInvoiceDetailScreen extends ConsumerStatefulWidget {
  const TenantInvoiceDetailScreen({super.key, required this.invoiceId});

  final String invoiceId;

  @override
  ConsumerState<TenantInvoiceDetailScreen> createState() =>
      _TenantInvoiceDetailScreenState();
}

class _TenantInvoiceDetailScreenState
    extends ConsumerState<TenantInvoiceDetailScreen> {
  Invoice? _invoice;
  ElectricityReading? _electricityReading;
  bool _loading = true;
  String? _error;
  bool _pdfLoading = false;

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
      final data = await ref
          .read(tenantRepositoryProvider)
          .invoiceDetail(widget.invoiceId);
      ElectricityReading? elecReading;
      final month = data?.month;
      if (month != null && month.isNotEmpty) {
        try {
          final elecData = await ref
              .read(tenantRepositoryProvider)
              .myElectricityReadings(month: month);
          if (elecData != null && elecData.readings.isNotEmpty) {
            elecReading = elecData.readings.first;
          }
        } on Exception {
          // best-effort
        }
      }
      if (!mounted) return;
      setState(() {
        _invoice = data;
        _electricityReading = elecReading;
        _loading = false;
        if (data == null) {
          _error = 'Invoice not found.';
        }
      });
    } on Exception catch (e) {
      if (!mounted) return;
      setState(() {
        _error = formatApiError(e);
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
      final number = _invoice?.invoiceNumber ?? widget.invoiceId;
      final fileName = 'invoice-$number.pdf';
      if (kIsWeb) {
        openBytesOnWeb(bytes: bytes, fileName: fileName);
      } else {
        final path = await openOrSaveBytes(bytes: bytes, fileName: fileName);
        if (!mounted) return;
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('PDF saved: $path')),
        );
      }
    } on Exception catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(formatApiError(e))),
      );
    } finally {
      if (mounted) setState(() => _pdfLoading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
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
                    ErrorBanner(message: _error!),
                    const SizedBox(height: 12),
                  ],
                  if (_invoice != null) ...[
                    _buildContent(context, _invoice!),
                    if (_invoice!.needsPayment) ...[
                      const SizedBox(height: 16),
                      FilledButton.icon(
                        onPressed: () => context.go(
                          '/tenant/payments?invoiceId=${Uri.encodeComponent(widget.invoiceId)}',
                        ),
                        icon: const Icon(Icons.payments_outlined),
                        label: const Text('Pay / Submit UTR'),
                      ),
                    ] else if (_invoice!.status == 'paid') ...[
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

  Widget _buildContent(BuildContext context, Invoice inv) {
    final lineItems = inv.lineItems;
    final payments = inv.payments;
    final tenant = inv.tenant;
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
                        inv.invoiceNumber,
                        style: Theme.of(context)
                            .textTheme
                            .titleLarge
                            ?.copyWith(fontWeight: FontWeight.w800),
                      ),
                    ),
                    StatusChip(label: inv.status),
                  ],
                ),
                const SizedBox(height: 8),
                _kv(context, 'Month', inv.month.isEmpty ? '--' : inv.month),
                _kv(context, 'Due date', formatDate(inv.dueDate)),
              ],
            ),
          ),
        ),
        const SizedBox(height: 16),
        if (tenant != null && !tenant.isEmpty) ...[
          _sectionTitle(context, 'Billed Resident'),
          Card(
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                children: [
                  if (tenant.name.isNotEmpty)
                    _kv(context, 'Tenant', tenant.name),
                  if (tenant.roomNumber.isNotEmpty)
                    _kv(
                      context,
                      'Room',
                      tenant.bedId.isNotEmpty
                          ? '${tenant.roomNumber} - Bed ${tenant.bedId}'
                          : tenant.roomNumber,
                    ),
                ],
              ),
            ),
          ),
          const SizedBox(height: 16),
        ],
        _sectionTitle(context, 'Line Items'),
        Card(
          child: Column(
            children: [
              if (lineItems.isEmpty)
                const ListTile(title: Text('No line items'))
              else
                ...lineItems.map(
                  (item) => ListTile(
                    dense: true,
                    title: Text(item.description),
                    trailing: Text(
                      formatMoney(item.amount),
                      style: const TextStyle(fontWeight: FontWeight.w700),
                    ),
                  ),
                ),
              const Divider(height: 1),
              ListTile(
                dense: true,
                title: const Text('Rent',
                    style: TextStyle(fontWeight: FontWeight.w600)),
                trailing: Text(formatMoney(inv.rentAmount)),
              ),
              ListTile(
                dense: true,
                title: const Text('Electricity',
                    style: TextStyle(fontWeight: FontWeight.w600)),
                trailing: Text(formatMoney(inv.electricityAmount)),
              ),
              ListTile(
                dense: true,
                title: const Text('Other charges',
                    style: TextStyle(fontWeight: FontWeight.w600)),
                trailing: Text(formatMoney(inv.otherCharges)),
              ),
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
                _kv(context, 'Total amount', formatMoney(inv.totalAmount)),
                _kv(context, 'Paid amount', formatMoney(inv.paidAmount)),
                _kv(context, 'Balance', formatMoney(inv.balance)),
              ],
            ),
          ),
        ),
        if (_electricityReading != null) ...[
          const SizedBox(height: 16),
          _sectionTitle(context, 'Electricity Meter Breakdown'),
          Card(
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      const Icon(Icons.bolt, color: Colors.amber, size: 20),
                      const SizedBox(width: 8),
                      Text(
                        'Meter Readings (${_electricityReading!.month ?? ''})',
                        style: const TextStyle(fontWeight: FontWeight.w700),
                      ),
                    ],
                  ),
                  const Divider(height: 16),
                  _kv(
                    context,
                    'Previous reading',
                    '${_electricityReading!.previousReading ?? '--'} kWh',
                  ),
                  _kv(
                    context,
                    'Current reading',
                    '${_electricityReading!.currentReading ?? '--'} kWh',
                  ),
                  _kv(
                    context,
                    'Units consumed',
                    '${_electricityReading!.unitsConsumed ?? '--'} units',
                  ),
                  _kv(
                    context,
                    'Rate per unit',
                    formatMoney(_electricityReading!.ratePerUnit),
                  ),
                  _kv(
                    context,
                    'Room total',
                    formatMoney(_electricityReading!.roomTotalAmount),
                  ),
                  _kv(
                    context,
                    'Room occupants',
                    '${_electricityReading!.occupantCount}',
                  ),
                  const Divider(height: 16),
                  _kv(
                    context,
                    'Your calculated share',
                    formatMoney(_electricityReading!.tenantShare),
                  ),
                  if ((_electricityReading!.variance?.abs() ?? 0) > 0.5) ...[
                    const Divider(height: 16),
                    _kv(
                      context,
                      'Bill variance',
                      formatMoney(_electricityReading!.variance),
                    ),
                    if ((_electricityReading!.varianceReason ?? '').isNotEmpty)
                      Padding(
                        padding: const EdgeInsets.only(top: 4),
                        child: Text(
                          _electricityReading!.varianceReason!,
                          style: const TextStyle(
                              fontSize: 12, color: Colors.grey, height: 1.4),
                        ),
                      ),
                  ],
                ],
              ),
            ),
          ),
        ],
        if (payments.isNotEmpty) ...[
          const SizedBox(height: 16),
          _sectionTitle(context, 'Payment History'),
          ...payments.map(
            (p) => ListCard(
              title: formatMoney(p.amount),
              subtitle: '${formatDate(p.createdAt)} - ${p.status}',
              trailing: StatusChip(label: p.status),
            ),
          ),
        ],
      ],
    );
  }

  Widget _sectionTitle(BuildContext context, String title) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: Text(
        title,
        style: Theme.of(context)
            .textTheme
            .titleMedium
            ?.copyWith(fontWeight: FontWeight.w800),
      ),
    );
  }

  Widget _kv(BuildContext context, String label, String value) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 4),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Text(label,
              style: TextStyle(
                color: Theme.of(context).colorScheme.onSurfaceVariant,
                fontSize: 14,
              )),
          Text(value, style: const TextStyle(fontWeight: FontWeight.w700)),
        ],
      ),
    );
  }
}
