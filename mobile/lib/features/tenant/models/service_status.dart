import 'package:equatable/equatable.dart';

class FacilityService extends Equatable {
  const FacilityService({
    this.id = '',
    this.serviceType = 'Service',
    this.status = 'operational',
    this.note,
    this.openComplaintCount = 0,
    this.lastUpdatedAt,
  });

  final String id;
  final String serviceType;
  final String status;
  final String? note;
  final int openComplaintCount;
  final String? lastUpdatedAt;

  factory FacilityService.fromJson(Map<String, dynamic> json) {
    final rawComplaints = json['openComplaintCount'];
    return FacilityService(
      id: (json['_id'] ?? json['id'])?.toString() ?? '',
      serviceType: json['serviceType']?.toString() ?? 'Service',
      status: json['status']?.toString() ?? 'operational',
      note: json['note']?.toString(),
      openComplaintCount: rawComplaints is num ? rawComplaints.toInt() : 0,
      lastUpdatedAt: json['lastUpdatedAt']?.toString(),
    );
  }

  @override
  List<Object?> get props => [
        id,
        serviceType,
        status,
        note,
        openComplaintCount,
        lastUpdatedAt,
      ];
}
