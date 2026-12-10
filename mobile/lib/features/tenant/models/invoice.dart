import 'package:equatable/equatable.dart';

class InvoiceLineItem extends Equatable {
  const InvoiceLineItem({
    required this.description,
    required this.amount,
  });

  final String description;
  final double amount;

  factory InvoiceLineItem.fromJson(Map<String, dynamic> json) {
    return InvoiceLineItem(
      description: json['description']?.toString() ?? '--',
      amount: _asDouble(json['amount']) ?? 0,
    );
  }

  @override
  List<Object?> get props => [description, amount];
}

class InvoicePaymentEntry extends Equatable {
  const InvoicePaymentEntry({
    required this.id,
    required this.amount,
    required this.status,
    this.createdAt,
  });

  final String id;
  final double amount;
  final String status;
  final String? createdAt;

  factory InvoicePaymentEntry.fromJson(Map<String, dynamic> json) {
    final rawId = json['_id'] ?? json['id'];
    return InvoicePaymentEntry(
      id: rawId?.toString() ?? '',
      amount: _asDouble(json['amount']) ?? 0,
      status: json['status']?.toString() ?? '--',
      createdAt: json['createdAt']?.toString(),
    );
  }

  @override
  List<Object?> get props => [id, amount, status, createdAt];
}

class InvoiceTenantSummary extends Equatable {
  const InvoiceTenantSummary({
    this.name = '',
    this.roomNumber = '',
    this.bedId = '',
  });

  final String name;
  final String roomNumber;
  final String bedId;

  bool get isEmpty => name.isEmpty && roomNumber.isEmpty;

  factory InvoiceTenantSummary.fromJson(Map<String, dynamic> json) {
    final user = json['userId'];
    final room = json['roomId'];
    return InvoiceTenantSummary(
      name: user is Map<dynamic, dynamic> ? (user['name']?.toString() ?? '') : '',
      roomNumber: room is Map<dynamic, dynamic>
          ? (room['roomNumber']?.toString() ?? '')
          : '',
      bedId: json['bedId']?.toString() ?? '',
    );
  }

  @override
  List<Object?> get props => [name, roomNumber, bedId];
}

class Invoice extends Equatable {
  const Invoice({
    required this.id,
    required this.invoiceNumber,
    required this.month,
    required this.status,
    required this.totalAmount,
    this.paidAmount = 0,
    this.balance,
    this.rentAmount,
    this.electricityAmount,
    this.otherCharges,
    this.dueDate,
    this.lineItems = const [],
    this.payments = const [],
    this.tenant,
  });

  final String id;
  final String invoiceNumber;
  final String month;
  final String status;
  final double totalAmount;
  final double paidAmount;
  final double? balance;
  final double? rentAmount;
  final double? electricityAmount;
  final double? otherCharges;
  final String? dueDate;
  final List<InvoiceLineItem> lineItems;
  final List<InvoicePaymentEntry> payments;
  final InvoiceTenantSummary? tenant;

  double get remainingDue => balance ?? (totalAmount - paidAmount);

  bool get needsPayment {
    final lower = status.toLowerCase();
    if (lower == 'paid' || lower == 'cancelled') return false;
    return (balance ?? 0) > 0 ||
        lower == 'unpaid' ||
        lower == 'partial' ||
        lower == 'overdue';
  }

  factory Invoice.fromJson(Map<String, dynamic> json) {
    final rawId = json['_id'] ?? json['id'];
    final rawLineItems = json['lineItems'];
    final rawPayments = json['payments'];
    final rawTenant = json['tenantId'];

    return Invoice(
      id: rawId?.toString() ?? '',
      invoiceNumber: json['invoiceNumber']?.toString() ??
          rawId?.toString() ??
          'Invoice',
      month: json['month']?.toString() ?? '',
      status: json['status']?.toString() ?? '--',
      totalAmount: _asDouble(json['totalAmount']) ?? 0,
      paidAmount: _asDouble(json['paidAmount']) ?? 0,
      balance: _asDouble(json['balance']),
      rentAmount: _asDouble(json['rentAmount']),
      electricityAmount: _asDouble(json['electricityAmount']),
      otherCharges: _asDouble(json['otherCharges']),
      dueDate: json['dueDate']?.toString(),
      lineItems: rawLineItems is List
          ? rawLineItems
              .whereType<Map<dynamic, dynamic>>()
              .map((e) => InvoiceLineItem.fromJson(Map<String, dynamic>.from(e)))
              .toList()
          : const [],
      payments: rawPayments is List
          ? rawPayments
              .whereType<Map<dynamic, dynamic>>()
              .map(
                (e) =>
                    InvoicePaymentEntry.fromJson(Map<String, dynamic>.from(e)),
              )
              .toList()
          : const [],
      tenant: rawTenant is Map<dynamic, dynamic>
          ? InvoiceTenantSummary.fromJson(Map<String, dynamic>.from(rawTenant))
          : null,
    );
  }

  @override
  List<Object?> get props => [
        id,
        invoiceNumber,
        month,
        status,
        totalAmount,
        paidAmount,
        balance,
        rentAmount,
        electricityAmount,
        otherCharges,
        dueDate,
        lineItems,
        payments,
        tenant,
      ];
}

double? _asDouble(dynamic value) {
  if (value is num) return value.toDouble();
  if (value is String) return double.tryParse(value);
  return null;
}
