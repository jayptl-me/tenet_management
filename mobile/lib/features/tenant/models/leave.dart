import 'package:equatable/equatable.dart';

class LeaveApplication extends Equatable {
  const LeaveApplication({
    required this.id,
    required this.fromDate,
    required this.toDate,
    required this.reason,
    required this.status,
  });

  final String id;
  final String fromDate;
  final String toDate;
  final String reason;
  final String status;

  bool get isPending => status == 'pending';

  factory LeaveApplication.fromJson(Map<String, dynamic> json) {
    final rawId = json['_id'] ?? json['id'];
    return LeaveApplication(
      id: rawId?.toString() ?? '',
      fromDate: (json['fromDate'] ?? json['startDate'])?.toString() ?? '',
      toDate: (json['toDate'] ?? json['endDate'])?.toString() ?? '',
      reason: json['reason']?.toString() ?? '',
      status: json['status']?.toString() ?? '--',
    );
  }

  @override
  List<Object?> get props => [id, fromDate, toDate, reason, status];
}
