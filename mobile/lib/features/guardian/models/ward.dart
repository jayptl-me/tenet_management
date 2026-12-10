import 'package:equatable/equatable.dart';

class WardDuesSummary extends Equatable {
  const WardDuesSummary({
    this.isClear = true,
    this.totalDue = 0,
    this.unpaidCount = 0,
    this.latestMonth,
  });

  final bool isClear;
  final num totalDue;
  final int unpaidCount;
  final String? latestMonth;

  factory WardDuesSummary.fromJson(Map<String, dynamic> json) {
    final rawUnpaid = json['unpaidCount'];
    return WardDuesSummary(
      isClear: json['isClear'] == true,
      totalDue: (json['totalDue'] as num?) ?? 0,
      unpaidCount: rawUnpaid is num ? rawUnpaid.toInt() : 0,
      latestMonth: json['latestMonth']?.toString(),
    );
  }

  @override
  List<Object?> get props => [isClear, totalDue, unpaidCount, latestMonth];
}

class WardOverview extends Equatable {
  const WardOverview({
    this.id,
    this.guardianName,
    this.guardianEmail,
    this.guardianPhone,
    this.relation,
    this.isEmergencyContact = false,
    this.wardName,
    this.wardPhone,
    this.roomNumber,
    this.sharingType,
    this.floorLabel,
    this.bedId,
    this.moveInDate,
    this.isActive = false,
    this.duesSummary,
  });

  final String? id;
  final String? guardianName;
  final String? guardianEmail;
  final String? guardianPhone;
  final String? relation;
  final bool isEmergencyContact;
  final String? wardName;
  final String? wardPhone;
  final String? roomNumber;
  final int? sharingType;
  final String? floorLabel;
  final String? bedId;
  final String? moveInDate;
  final bool isActive;
  final WardDuesSummary? duesSummary;

  factory WardOverview.fromJson(Map<String, dynamic> json) {
    final rawTenant = json['tenant'];
    final tenant =
        rawTenant is Map ? Map<String, dynamic>.from(rawTenant) : null;
    final rawTenantUser = tenant?['user'];
    final tenantUser =
        rawTenantUser is Map ? Map<String, dynamic>.from(rawTenantUser) : null;
    final rawRoom = tenant?['room'];
    final room = rawRoom is Map ? Map<String, dynamic>.from(rawRoom) : null;
    final rawFloor = room?['floor'];
    final floor = rawFloor is Map ? Map<String, dynamic>.from(rawFloor) : null;
    final rawDues = json['duesSummary'];

    final rawSharing = room?['sharingType'] ?? json['sharingType'];

    return WardOverview(
      id: (json['id'] ?? json['_id'] ?? tenant?['_id'] ?? tenant?['id'])
          ?.toString(),
      guardianName: tenant != null ? json['name']?.toString() : null,
      guardianEmail: json['email']?.toString(),
      guardianPhone: json['phone']?.toString(),
      relation: json['relation']?.toString(),
      isEmergencyContact: json['isEmergencyContact'] == true,
      wardName: tenantUser?['name']?.toString() ??
          (tenant == null ? json['name']?.toString() : null),
      wardPhone: tenantUser?['phone']?.toString(),
      roomNumber:
          room?['roomNumber']?.toString() ?? json['roomNumber']?.toString(),
      sharingType: rawSharing is num ? rawSharing.toInt() : null,
      floorLabel: floor?['label']?.toString(),
      bedId: tenant?['bedId']?.toString() ?? json['bedId']?.toString(),
      moveInDate:
          tenant?['moveInDate']?.toString() ?? json['moveInDate']?.toString(),
      isActive: tenant?['isActive'] == true || json['isActive'] == true,
      duesSummary: rawDues is Map
          ? WardDuesSummary.fromJson(Map<String, dynamic>.from(rawDues))
          : null,
    );
  }

  @override
  List<Object?> get props => [
        id,
        guardianName,
        guardianEmail,
        guardianPhone,
        relation,
        isEmergencyContact,
        wardName,
        wardPhone,
        roomNumber,
        sharingType,
        floorLabel,
        bedId,
        moveInDate,
        isActive,
        duesSummary,
      ];
}
