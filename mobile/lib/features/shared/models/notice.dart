import 'package:equatable/equatable.dart';

class Notice extends Equatable {
  const Notice({
    required this.id,
    required this.title,
    required this.content,
    this.pinned = false,
    this.priority,
    this.createdAt,
  });

  final String id;
  final String title;
  final String content;
  final bool pinned;
  final String? priority;
  final String? createdAt;

  factory Notice.fromJson(Map<String, dynamic> json) {
    final rawId = json['_id'] ?? json['id'];
    final rawContent = json['content'] ?? json['body'];
    return Notice(
      id: rawId?.toString() ?? '',
      title: json['title']?.toString() ?? 'Notice',
      content: rawContent?.toString() ?? '',
      pinned: json['pinned'] == true,
      priority: json['priority']?.toString(),
      createdAt: json['createdAt']?.toString(),
    );
  }

  @override
  List<Object?> get props => [id, title, content, pinned, priority, createdAt];
}
