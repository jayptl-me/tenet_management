import 'package:equatable/equatable.dart';

class Complaint extends Equatable {
  const Complaint({
    required this.id,
    required this.title,
    required this.category,
    required this.priority,
    required this.status,
    this.description,
    this.roomNumber,
    this.photos = const [],
    this.adminNotes,
    this.createdAt,
    this.updatedAt,
    this.resolvedAt,
  });

  final String id;
  final String title;
  final String category;
  final String priority;
  final String status;
  final String? description;
  final String? roomNumber;
  final List<String> photos;
  final String? adminNotes;
  final String? createdAt;
  final String? updatedAt;
  final String? resolvedAt;

  factory Complaint.fromJson(Map<String, dynamic> json) {
    final rawId = json['_id'] ?? json['id'];
    final room = json['room'];
    final tenant = json['tenant'];
    String? roomNumber;
    if (room is Map<dynamic, dynamic>) {
      roomNumber = room['roomNumber']?.toString();
    } else if (tenant is Map<dynamic, dynamic>) {
      final tenantRoom = tenant['room'];
      if (tenantRoom is Map<dynamic, dynamic>) {
        roomNumber = tenantRoom['roomNumber']?.toString();
      }
    }

    final photos = <String>[];
    final rawPhotos = json['photos'];
    if (rawPhotos is List) {
      for (final item in rawPhotos) {
        final s = item?.toString() ?? '';
        if (s.isNotEmpty) photos.add(s);
      }
    }

    return Complaint(
      id: rawId?.toString() ?? '',
      title: json['title']?.toString() ?? 'Complaint',
      category: json['category']?.toString() ?? 'other',
      priority: json['priority']?.toString() ?? 'medium',
      status: json['status']?.toString() ?? 'open',
      description: json['description']?.toString(),
      roomNumber: roomNumber,
      photos: photos,
      adminNotes: json['adminNotes']?.toString(),
      createdAt: json['createdAt']?.toString(),
      updatedAt: json['updatedAt']?.toString(),
      resolvedAt: json['resolvedAt']?.toString(),
    );
  }

  @override
  List<Object?> get props => [
        id,
        title,
        category,
        priority,
        status,
        description,
        roomNumber,
        photos,
        adminNotes,
        createdAt,
        updatedAt,
        resolvedAt,
      ];
}
