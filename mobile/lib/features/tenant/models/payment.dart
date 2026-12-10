import 'package:equatable/equatable.dart';

class Payment extends Equatable {
  const Payment({
    required this.id,
    required this.amount,
    required this.method,
    required this.status,
    this.type = '--',
    this.utrNumber,
    this.paidAt,
    this.createdAt,
    this.notes,
    this.invoiceReference,
  });

  final String id;
  final double amount;
  final String method;
  final String status;
  final String type;
  final String? utrNumber;
  final String? paidAt;
  final String? createdAt;
  final String? notes;
  final String? invoiceReference;

  bool get canViewReceipt =>
      status == 'paid' || status == 'approved' || status == 'completed';

  factory Payment.fromJson(Map<String, dynamic> json) {
    final rawId = json['_id'] ?? json['id'];
    final rawInvoice = json['invoiceId'];
    String? invoiceRef;
    if (rawInvoice is Map<dynamic, dynamic>) {
      invoiceRef = rawInvoice['invoiceNumber']?.toString() ??
          rawInvoice['_id']?.toString();
    } else {
      invoiceRef = json['invoiceNumber']?.toString() ?? rawInvoice?.toString();
    }

    return Payment(
      id: rawId?.toString() ?? '',
      amount: _asDouble(json['amount']) ?? 0,
      method: json['method']?.toString() ?? '--',
      status: json['status']?.toString() ?? '--',
      type: json['type']?.toString() ?? '--',
      utrNumber: json['utrNumber']?.toString(),
      paidAt: json['paidAt']?.toString(),
      createdAt: json['createdAt']?.toString(),
      notes: json['notes']?.toString(),
      invoiceReference: invoiceRef,
    );
  }

  @override
  List<Object?> get props => [
        id,
        amount,
        method,
        status,
        type,
        utrNumber,
        paidAt,
        createdAt,
        notes,
        invoiceReference,
      ];
}

class PaymentQr extends Equatable {
  const PaymentQr({
    this.qrDataUrl,
    this.upiDeepLink,
    this.upiId,
    this.payeeName,
    this.amount,
    this.invoiceNumber,
  });

  final String? qrDataUrl;
  final String? upiDeepLink;
  final String? upiId;
  final String? payeeName;
  final double? amount;
  final String? invoiceNumber;

  factory PaymentQr.fromJson(Map<String, dynamic> json) {
    return PaymentQr(
      qrDataUrl: json['qrDataUrl']?.toString(),
      upiDeepLink: json['upiDeepLink']?.toString(),
      upiId: json['upiId']?.toString(),
      payeeName: json['payeeName']?.toString(),
      amount: _asDouble(json['amount']),
      invoiceNumber: json['invoiceNumber']?.toString(),
    );
  }

  @override
  List<Object?> get props => [
        qrDataUrl,
        upiDeepLink,
        upiId,
        payeeName,
        amount,
        invoiceNumber,
      ];
}

class PaymentReceipt extends Equatable {
  const PaymentReceipt({
    required this.id,
    required this.amount,
    required this.method,
    required this.status,
    this.paidAt,
    this.createdAt,
    this.utrNumber,
    this.tenantName = 'Tenant',
    this.roomNumber,
  });

  final String id;
  final double amount;
  final String method;
  final String status;
  final String? paidAt;
  final String? createdAt;
  final String? utrNumber;
  final String tenantName;
  final String? roomNumber;

  factory PaymentReceipt.fromJson(Map<String, dynamic> json) {
    final rawId = json['_id'] ?? json['id'];
    final tenant = json['tenantId'] is Map<dynamic, dynamic>
        ? json['tenantId'] as Map<dynamic, dynamic>
        : null;
    final tenantUser = tenant?['userId'] is Map<dynamic, dynamic>
        ? tenant!['userId'] as Map<dynamic, dynamic>
        : null;
    final room = tenant?['roomId'] is Map<dynamic, dynamic>
        ? tenant!['roomId'] as Map<dynamic, dynamic>
        : null;

    return PaymentReceipt(
      id: rawId?.toString() ?? '',
      amount: _asDouble(json['amount']) ?? 0,
      method: json['method']?.toString() ?? '--',
      status: json['status']?.toString() ?? '--',
      paidAt: json['paidAt']?.toString(),
      createdAt: json['createdAt']?.toString(),
      utrNumber: json['utrNumber']?.toString(),
      tenantName: tenantUser?['name']?.toString() ?? 'Tenant',
      roomNumber: room?['roomNumber']?.toString(),
    );
  }

  @override
  List<Object?> get props => [
        id,
        amount,
        method,
        status,
        paidAt,
        createdAt,
        utrNumber,
        tenantName,
        roomNumber,
      ];
}

double? _asDouble(dynamic value) {
  if (value is num) return value.toDouble();
  if (value is String) return double.tryParse(value);
  return null;
}
