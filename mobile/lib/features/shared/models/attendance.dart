import 'package:equatable/equatable.dart';

class AttendanceRecord extends Equatable {
  const AttendanceRecord({
    required this.id,
    required this.date,
    required this.status,
    this.checkIn,
    this.checkOut,
  });

  final String id;
  final String date;
  final String status;
  final String? checkIn;
  final String? checkOut;

  factory AttendanceRecord.fromJson(Map<String, dynamic> json) {
    final rawId = json['_id'] ?? json['id'];
    final rawCheckIn = json['checkInTime'] ?? json['checkIn'];
    final rawCheckOut = json['checkOutTime'] ?? json['checkOut'];
    return AttendanceRecord(
      id: rawId?.toString() ?? '',
      date: json['date']?.toString() ?? '',
      status: json['status']?.toString() ?? '--',
      checkIn: rawCheckIn?.toString(),
      checkOut: rawCheckOut?.toString(),
    );
  }

  @override
  List<Object?> get props => [id, date, status, checkIn, checkOut];
}

class AttendanceSummary extends Equatable {
  const AttendanceSummary({
    this.present = 0,
    this.absent = 0,
    this.onLeave = 0,
    this.notReturned = 0,
    this.totalDays = 0,
    this.attendancePercentage = 0,
  });

  final int present;
  final int absent;
  final int onLeave;
  final int notReturned;
  final int totalDays;
  final double attendancePercentage;

  factory AttendanceSummary.fromJson(Map<String, dynamic> json) {
    return AttendanceSummary(
      present: _toInt(json['present']),
      absent: _toInt(json['absent']),
      onLeave: _toInt(json['onLeave'] ?? json['on_leave']),
      notReturned: _toInt(json['notReturned'] ?? json['not_returned']),
      totalDays: _toInt(json['totalDays'] ?? json['total']),
      attendancePercentage: _toDouble(json['attendancePercentage']),
    );
  }

  static int _toInt(dynamic value) {
    if (value is int) return value;
    if (value is num) return value.toInt();
    if (value is String) return int.tryParse(value) ?? 0;
    return 0;
  }

  static double _toDouble(dynamic value) {
    if (value is num) return value.toDouble();
    if (value is String) return double.tryParse(value) ?? 0;
    return 0;
  }

  @override
  List<Object?> get props => [
        present,
        absent,
        onLeave,
        notReturned,
        totalDays,
        attendancePercentage,
      ];
}
