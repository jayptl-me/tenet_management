import 'package:equatable/equatable.dart';

class EmergencyContact extends Equatable {
  const EmergencyContact({
    this.name,
    this.phone,
    this.relation,
  });

  final String? name;
  final String? phone;
  final String? relation;

  bool get isPresent =>
      (name != null && name!.isNotEmpty) ||
      (phone != null && phone!.isNotEmpty);

  factory EmergencyContact.fromJson(Map<String, dynamic> json) {
    return EmergencyContact(
      name: json['name']?.toString(),
      phone: json['phone']?.toString(),
      relation: json['relation']?.toString(),
    );
  }

  Map<String, dynamic> toJson() => {
        if (name != null) 'name': name,
        if (phone != null) 'phone': phone,
        if (relation != null) 'relation': relation,
      };

  @override
  List<Object?> get props => [name, phone, relation];
}

class TenantDocuments extends Equatable {
  const TenantDocuments({
    this.photoUrl,
    this.idUrl,
    this.aadhaarUrl,
    this.idType,
    this.idNumberMasked,
    this.isVerified = false,
  });

  final String? photoUrl;
  final String? idUrl;
  final String? aadhaarUrl;
  final String? idType;
  final String? idNumberMasked;
  final bool isVerified;

  bool get idOnFile =>
      (idUrl != null && idUrl!.isNotEmpty) ||
      (aadhaarUrl != null && aadhaarUrl!.isNotEmpty);

  bool get photoOnFile => photoUrl != null && photoUrl!.isNotEmpty;

  TenantDocuments copyWith({
    String? photoUrl,
    String? idUrl,
    String? aadhaarUrl,
    String? idType,
    String? idNumberMasked,
    bool? isVerified,
  }) {
    return TenantDocuments(
      photoUrl: photoUrl ?? this.photoUrl,
      idUrl: idUrl ?? this.idUrl,
      aadhaarUrl: aadhaarUrl ?? this.aadhaarUrl,
      idType: idType ?? this.idType,
      idNumberMasked: idNumberMasked ?? this.idNumberMasked,
      isVerified: isVerified ?? this.isVerified,
    );
  }

  factory TenantDocuments.fromJson(Map<String, dynamic> json) {
    return TenantDocuments(
      photoUrl: json['photoUrl']?.toString(),
      idUrl: json['idUrl']?.toString(),
      aadhaarUrl: json['aadhaarUrl']?.toString(),
      idType: json['idType']?.toString(),
      idNumberMasked: json['idNumberMasked']?.toString(),
      isVerified: json['isVerified'] == true,
    );
  }

  @override
  List<Object?> get props => [
        photoUrl,
        idUrl,
        aadhaarUrl,
        idType,
        idNumberMasked,
        isVerified,
      ];
}

class TenantRoomSummary extends Equatable {
  const TenantRoomSummary({
    this.id,
    this.roomNumber,
    this.floorId,
    this.floorLabel,
  });

  final String? id;
  final String? roomNumber;
  final String? floorId;
  final String? floorLabel;

  factory TenantRoomSummary.fromJson(Map<String, dynamic> json) {
    final rawFloor = json['floor'];
    String? floorId;
    String? floorLabel;
    if (rawFloor is Map) {
      floorId = (rawFloor['_id'] ?? rawFloor['id'])?.toString();
      floorLabel = rawFloor['label']?.toString();
    } else if (rawFloor != null) {
      floorId = rawFloor.toString();
    }
    return TenantRoomSummary(
      id: (json['_id'] ?? json['id'])?.toString(),
      roomNumber: json['roomNumber']?.toString(),
      floorId: floorId,
      floorLabel: floorLabel,
    );
  }

  @override
  List<Object?> get props => [id, roomNumber, floorId, floorLabel];
}

class TenantProfile extends Equatable {
  const TenantProfile({
    this.id = '',
    this.userName,
    this.userEmail,
    this.userPhone,
    this.room,
    this.roomId,
    this.bedId,
    this.monthlyRent,
    this.depositPaid,
    this.moveInDate,
    this.moveOutDate,
    this.isActive = false,
    this.emergencyContact,
    this.documents = const TenantDocuments(),
  });

  final String id;
  final String? userName;
  final String? userEmail;
  final String? userPhone;
  final TenantRoomSummary? room;
  final String? roomId;
  final String? bedId;
  final num? monthlyRent;
  final num? depositPaid;
  final String? moveInDate;
  final String? moveOutDate;
  final bool isActive;
  final EmergencyContact? emergencyContact;
  final TenantDocuments documents;

  String? get resolvedRoomId => room?.id ?? roomId;

  TenantProfile copyWith({
    TenantDocuments? documents,
    String? userPhone,
    EmergencyContact? emergencyContact,
  }) {
    return TenantProfile(
      id: id,
      userName: userName,
      userEmail: userEmail,
      userPhone: userPhone ?? this.userPhone,
      room: room,
      roomId: roomId,
      bedId: bedId,
      monthlyRent: monthlyRent,
      depositPaid: depositPaid,
      moveInDate: moveInDate,
      moveOutDate: moveOutDate,
      isActive: isActive,
      emergencyContact: emergencyContact ?? this.emergencyContact,
      documents: documents ?? this.documents,
    );
  }

  factory TenantProfile.fromJson(Map<String, dynamic> json) {
    final rawUser = json['user'];
    final user = rawUser is Map ? Map<String, dynamic>.from(rawUser) : null;
    final rawRoom = json['room'];
    final rawEmergency = json['emergencyContact'];
    final rawDocs = json['documents'];

    return TenantProfile(
      id: (json['_id'] ?? json['id'])?.toString() ?? '',
      userName: user?['name']?.toString() ?? json['name']?.toString(),
      userEmail: user?['email']?.toString() ?? json['email']?.toString(),
      userPhone: user?['phone']?.toString() ?? json['phone']?.toString(),
      room: rawRoom is Map
          ? TenantRoomSummary.fromJson(Map<String, dynamic>.from(rawRoom))
          : null,
      roomId: json['roomId']?.toString(),
      bedId: json['bedId']?.toString(),
      monthlyRent: json['monthlyRent'] as num?,
      depositPaid: json['depositPaid'] as num?,
      moveInDate: json['moveInDate']?.toString(),
      moveOutDate: json['moveOutDate']?.toString(),
      isActive: json['isActive'] == true,
      emergencyContact: rawEmergency is Map
          ? EmergencyContact.fromJson(Map<String, dynamic>.from(rawEmergency))
          : null,
      documents: rawDocs is Map
          ? TenantDocuments.fromJson(Map<String, dynamic>.from(rawDocs))
          : const TenantDocuments(),
    );
  }

  @override
  List<Object?> get props => [
        id,
        userName,
        userEmail,
        userPhone,
        room,
        roomId,
        bedId,
        monthlyRent,
        depositPaid,
        moveInDate,
        moveOutDate,
        isActive,
        emergencyContact,
        documents,
      ];
}
