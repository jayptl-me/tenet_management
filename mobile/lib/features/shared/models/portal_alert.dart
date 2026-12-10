enum PortalStreamStatus {
  disconnected,
  connecting,
  live,
  reconnecting,
}

class PortalAlert {
  const PortalAlert({
    required this.id,
    required this.category,
    required this.severity,
    required this.priority,
    required this.title,
    required this.body,
    required this.actionLabel,
    required this.targetRoute,
    required this.createdAt,
    this.notificationId,
    this.metadata = const {},
  });

  final String id;
  final String category;
  final String severity;
  final int priority;
  final String title;
  final String body;
  final String actionLabel;
  final String targetRoute;
  final String createdAt;
  final String? notificationId;
  final Map<String, dynamic> metadata;

  bool get isCritical => severity == 'critical' || category == 'emergency';

  factory PortalAlert.fromJson(Map<String, dynamic> json) {
    final rawMeta = json['metadata'];
    return PortalAlert(
      id: json['id']?.toString() ?? '',
      category: json['category']?.toString() ?? 'info',
      severity: json['severity']?.toString() ?? 'warning',
      priority: (json['priority'] as num?)?.toInt() ?? 5,
      title: json['title']?.toString() ?? 'Alert',
      body: json['body']?.toString() ?? '',
      actionLabel: json['actionLabel']?.toString() ?? 'View',
      targetRoute: json['targetRoute']?.toString() ?? '',
      createdAt: json['createdAt']?.toString() ?? '',
      notificationId: json['notificationId']?.toString(),
      metadata: rawMeta is Map
          ? Map<String, dynamic>.from(rawMeta)
          : const {},
    );
  }

  /// Build an immediate proactive banner from a live `notification_created` SSE payload.
  /// Returns null for routine non-banner notification types.
  static PortalAlert? fromSseNotification(
    Map<String, dynamic> data, {
    required bool isGuardian,
  }) {
    final type = data['type']?.toString() ?? '';
    final notifId = (data['id'] ?? data['_id'])?.toString() ?? '';
    final title = data['title']?.toString() ?? 'Alert';
    final body = data['body']?.toString() ?? '';
    final createdAt = (data['sentAt'] ?? data['createdAt'])?.toString() ??
        DateTime.now().toUtc().toIso8601String();
    final rawData = data['data'];
    final extra = rawData is Map ? Map<String, dynamic>.from(rawData) : const <String, dynamic>{};

    if (type == 'emergency') {
      return PortalAlert(
        id: 'emergency:${notifId.isNotEmpty ? notifId : createdAt}',
        category: 'emergency',
        severity: 'critical',
        priority: 1,
        title: title,
        body: body,
        actionLabel: 'View',
        targetRoute: isGuardian ? '/guardian/notifications' : '/tenant/notifications',
        notificationId: notifId.isEmpty ? null : notifId,
        createdAt: createdAt,
        metadata: extra,
      );
    }

    if (type == 'attendance_anomaly' && isGuardian) {
      final status = extra['status']?.toString() ?? 'absent';
      return PortalAlert(
        id: 'attendance_anomaly:${notifId.isNotEmpty ? notifId : createdAt}',
        category: 'attendance_anomaly',
        severity: status == 'not_returned' ? 'critical' : 'warning',
        priority: 2,
        title: title,
        body: body,
        actionLabel: 'View',
        targetRoute: '/guardian/attendance',
        notificationId: notifId.isEmpty ? null : notifId,
        createdAt: createdAt,
        metadata: extra,
      );
    }

    if (type == 'service_update' && !isGuardian) {
      return PortalAlert(
        id: 'service_outage:${notifId.isNotEmpty ? notifId : createdAt}',
        category: 'service_outage',
        severity: 'warning',
        priority: 3,
        title: title,
        body: body,
        actionLabel: 'View',
        targetRoute: '/tenant/services',
        notificationId: notifId.isEmpty ? null : notifId,
        createdAt: createdAt,
        metadata: extra,
      );
    }

    return null;
  }
}
