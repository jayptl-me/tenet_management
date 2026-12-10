import 'package:equatable/equatable.dart';

class ElectricityReading extends Equatable {
  const ElectricityReading({
    this.month,
    this.status = 'finalized',
    this.tenantShare,
    this.occupantCount = 1,
    this.roomTotalAmount,
    this.computedRoomTotal,
    this.previousReading,
    this.currentReading,
    this.unitsConsumed,
    this.ratePerUnit,
    this.variance,
    this.varianceReason,
    this.billImageUrl,
  });

  final String? month;
  final String status;
  final num? tenantShare;
  final int occupantCount;
  final num? roomTotalAmount;
  final num? computedRoomTotal;
  final num? previousReading;
  final num? currentReading;
  final num? unitsConsumed;
  final num? ratePerUnit;
  final num? variance;
  final String? varianceReason;
  final String? billImageUrl;

  factory ElectricityReading.fromJson(Map<String, dynamic> json) {
    final rawOccupants = json['occupantCount'];
    return ElectricityReading(
      month: json['month']?.toString(),
      status: json['status']?.toString() ?? 'finalized',
      tenantShare: json['tenantShare'] as num?,
      occupantCount: rawOccupants is num ? rawOccupants.toInt() : 1,
      roomTotalAmount: json['roomTotalAmount'] as num?,
      computedRoomTotal: json['computedRoomTotal'] as num?,
      previousReading: json['previousReading'] as num?,
      currentReading: json['currentReading'] as num?,
      unitsConsumed: json['unitsConsumed'] as num?,
      ratePerUnit: json['ratePerUnit'] as num?,
      variance: json['variance'] as num?,
      varianceReason: json['varianceReason']?.toString(),
      billImageUrl: json['billImageUrl']?.toString(),
    );
  }

  @override
  List<Object?> get props => [
        month,
        status,
        tenantShare,
        occupantCount,
        roomTotalAmount,
        computedRoomTotal,
        previousReading,
        currentReading,
        unitsConsumed,
        ratePerUnit,
        variance,
        varianceReason,
        billImageUrl,
      ];
}

class ElectricityReadingsResponse extends Equatable {
  const ElectricityReadingsResponse({
    this.roomNumber,
    this.readings = const [],
  });

  final String? roomNumber;
  final List<ElectricityReading> readings;

  factory ElectricityReadingsResponse.fromJson(Map<String, dynamic> json) {
    final rawReadings = json['readings'];
    return ElectricityReadingsResponse(
      roomNumber: json['roomNumber']?.toString(),
      readings: rawReadings is List
          ? rawReadings
              .whereType<Map<dynamic, dynamic>>()
              .map(
                (r) => ElectricityReading.fromJson(Map<String, dynamic>.from(r)),
              )
              .toList()
          : const [],
    );
  }

  @override
  List<Object?> get props => [roomNumber, readings];
}
