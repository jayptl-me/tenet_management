import 'package:equatable/equatable.dart';

class RoomBed extends Equatable {
  const RoomBed({
    required this.bedId,
    this.isOccupied = false,
    this.tenantName,
  });

  final String bedId;
  final bool isOccupied;
  final String? tenantName;

  factory RoomBed.fromJson(Map<String, dynamic> json) {
    return RoomBed(
      bedId: json['bedId']?.toString() ?? '',
      isOccupied: json['isOccupied'] == true,
      tenantName: json['tenantName']?.toString(),
    );
  }

  @override
  List<Object?> get props => [bedId, isOccupied, tenantName];
}

class RoomAmenity extends Equatable {
  const RoomAmenity({
    required this.amenityKey,
    this.status = 'operational',
  });

  final String amenityKey;
  final String status;

  factory RoomAmenity.fromJson(Map<String, dynamic> json) {
    return RoomAmenity(
      amenityKey: json['amenityKey']?.toString() ?? 'other',
      status: json['status']?.toString() ?? 'operational',
    );
  }

  @override
  List<Object?> get props => [amenityKey, status];
}

class RoomDetails extends Equatable {
  const RoomDetails({
    required this.id,
    this.roomNumber,
    this.sharingType = 2,
    this.floorLabel,
    this.myBedId,
    this.beds = const [],
    this.roomAmenities = const [],
    this.photos = const [],
    this.myMonthlyRent,
    this.myDepositPaid,
    this.myMoveInDate,
  });

  final String id;
  final String? roomNumber;
  final int sharingType;
  final String? floorLabel;
  final String? myBedId;
  final List<RoomBed> beds;
  final List<RoomAmenity> roomAmenities;
  final List<String> photos;
  final num? myMonthlyRent;
  final num? myDepositPaid;
  final String? myMoveInDate;

  int get occupiedCount => beds.where((b) => b.isOccupied).length;

  factory RoomDetails.fromJson(Map<String, dynamic> json) {
    final rawFloor = json['floor'];
    final rawBeds = json['beds'];
    final rawAmenities = json['roomAmenities'];
    final rawPhotos = json['photos'];
    final rawSharing = json['sharingType'];

    return RoomDetails(
      id: (json['_id'] ?? json['id'])?.toString() ?? '',
      roomNumber: json['roomNumber']?.toString(),
      sharingType: rawSharing is num ? rawSharing.toInt() : 2,
      floorLabel: rawFloor is Map ? rawFloor['label']?.toString() : null,
      myBedId: json['myBedId']?.toString(),
      beds: rawBeds is List
          ? rawBeds
              .whereType<Map<dynamic, dynamic>>()
              .map((b) => RoomBed.fromJson(Map<String, dynamic>.from(b)))
              .toList()
          : const [],
      roomAmenities: rawAmenities is List
          ? rawAmenities
              .whereType<Map<dynamic, dynamic>>()
              .map((a) => RoomAmenity.fromJson(Map<String, dynamic>.from(a)))
              .toList()
          : const [],
      photos: rawPhotos is List ? rawPhotos.whereType<String>().toList() : const [],
      myMonthlyRent: json['myMonthlyRent'] as num?,
      myDepositPaid: json['myDepositPaid'] as num?,
      myMoveInDate: json['myMoveInDate']?.toString(),
    );
  }

  @override
  List<Object?> get props => [
        id,
        roomNumber,
        sharingType,
        floorLabel,
        myBedId,
        beds,
        roomAmenities,
        photos,
        myMonthlyRent,
        myDepositPaid,
        myMoveInDate,
      ];
}
