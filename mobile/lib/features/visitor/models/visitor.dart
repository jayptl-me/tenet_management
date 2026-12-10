import 'package:equatable/equatable.dart';

class Visitor extends Equatable {
  const Visitor({
    required this.id,
    this.visitorName,
    this.visitorPhone,
    this.purpose,
    this.status = '',
    this.expectedArrival,
    this.actualArrival,
    this.actualDeparture,
    this.hostName,
    this.hostRoom,
  });

  final String id;
  final String? visitorName;
  final String? visitorPhone;
  final String? purpose;
  final String status;
  final String? expectedArrival;
  final String? actualArrival;
  final String? actualDeparture;
  final String? hostName;
  final String? hostRoom;

  String get displayName =>
      (visitorName != null && visitorName!.isNotEmpty)
          ? visitorName!
          : 'Visitor';

  String get passCode =>
      id.length > 6 ? id.substring(id.length - 6).toUpperCase() : id.toUpperCase();

  factory Visitor.fromJson(Map<String, dynamic> json) {
    final rawTenant = json['tenantId'];
    final tenant =
        rawTenant is Map ? Map<String, dynamic>.from(rawTenant) : null;
    final rawUser = tenant?['user'];
    final rawRoom = tenant?['room'];

    return Visitor(
      id: (json['_id'] ?? json['id'])?.toString() ?? '',
      visitorName:
          json['visitorName']?.toString() ?? json['name']?.toString(),
      visitorPhone:
          json['visitorPhone']?.toString() ?? json['phone']?.toString(),
      purpose: json['purpose']?.toString(),
      status: json['status']?.toString() ?? '',
      expectedArrival: json['expectedArrival']?.toString(),
      actualArrival: json['actualArrival']?.toString(),
      actualDeparture: json['actualDeparture']?.toString(),
      hostName: rawUser is Map ? rawUser['name']?.toString() : null,
      hostRoom: rawRoom is Map ? rawRoom['roomNumber']?.toString() : null,
    );
  }

  @override
  List<Object?> get props => [
        id,
        visitorName,
        visitorPhone,
        purpose,
        status,
        expectedArrival,
        actualArrival,
        actualDeparture,
        hostName,
        hostRoom,
      ];
}
