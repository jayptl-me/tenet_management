import 'package:equatable/equatable.dart';

class NotificationItem extends Equatable {
  const NotificationItem({
    required this.id,
    this.title,
    this.body,
    this.type,
    this.isRead = false,
    this.createdAt,
    this.sentAt,
    this.invoiceId,
    this.complaintId,
  });

  final String id;
  final String? title;
  final String? body;
  final String? type;
  final bool isRead;
  final String? createdAt;
  final String? sentAt;
  final String? invoiceId;
  final String? complaintId;

  String? get timestamp => createdAt ?? sentAt;
  bool get isEmergency => type == 'emergency';

  NotificationItem copyWith({bool? isRead}) {
    return NotificationItem(
      id: id,
      title: title,
      body: body,
      type: type,
      isRead: isRead ?? this.isRead,
      createdAt: createdAt,
      sentAt: sentAt,
      invoiceId: invoiceId,
      complaintId: complaintId,
    );
  }

  factory NotificationItem.fromJson(
    Map<String, dynamic> json, {
    String? userId,
  }) {
    bool isRead;
    if (json['isRead'] is bool) {
      isRead = json['isRead'] as bool;
    } else if (json['unreadBy'] is List && userId != null && userId.isNotEmpty) {
      final unread = (json['unreadBy'] as List<dynamic>)
          .map((e) => e.toString())
          .toList();
      isRead = !unread.contains(userId);
    } else {
      isRead = false;
    }

    final rawData = json['data'];
    final data = rawData is Map ? Map<String, dynamic>.from(rawData) : null;

    return NotificationItem(
      id: (json['id'] ?? json['_id'])?.toString() ?? '',
      title: json['title']?.toString(),
      body: json['body']?.toString(),
      type: json['type']?.toString(),
      isRead: isRead,
      createdAt: json['createdAt']?.toString(),
      sentAt: json['sentAt']?.toString(),
      invoiceId: data?['invoiceId']?.toString(),
      complaintId: data?['complaintId']?.toString(),
    );
  }

  @override
  List<Object?> get props => [
        id,
        title,
        body,
        type,
        isRead,
        createdAt,
        sentAt,
        invoiceId,
        complaintId,
      ];
}
