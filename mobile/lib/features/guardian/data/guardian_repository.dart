import '../../../core/network/api_client.dart';

class GuardianRepository {
  GuardianRepository(this._api);
  final ApiClient _api;

  Future<Map<String, dynamic>?> ward() async {
    final data = await _api.getJson('guardians/me/ward', parse: (d) => d);
    if (data is Map) return Map<String, dynamic>.from(data);
    return null;
  }

  Future<List<Map<String, dynamic>>> wardAttendance({
    String? fromDate,
    String? toDate,
    int limit = 100,
  }) async {
    final data = await _api.getJson(
      'guardians/me/ward/attendance',
      query: {
        'limit': limit,
        if (fromDate != null && fromDate.isNotEmpty) 'fromDate': fromDate,
        if (toDate != null && toDate.isNotEmpty) 'toDate': toDate,
      },
      parse: (d) => d,
    );
    if (data is List) {
      return data
          .whereType<Map>()
          .map((e) => Map<String, dynamic>.from(e))
          .toList();
    }
    if (data is Map && data['data'] is List) {
      return (data['data'] as List)
          .whereType<Map>()
          .map((e) => Map<String, dynamic>.from(e))
          .toList();
    }
    return const [];
  }

  /// Portal notice feed (API resolves ward floor/room for guardians).
  /// API returns a {success, data} wrapper — unwrap the list like wardAttendance does.
  Future<List<Map<String, dynamic>>> notices() async {
    final data = await _api.getJson('notices', parse: (d) => d);
    if (data is Map && data['data'] is List) {
      return (data['data'] as List)
          .whereType<Map>()
          .map((e) => Map<String, dynamic>.from(e))
          .toList();
    }
    if (data is List) {
      return data
          .whereType<Map>()
          .map((e) => Map<String, dynamic>.from(e))
          .toList();
    }
    return const [];
  }

  /// Unread notification count from `GET notifications/unread-count`.
  Future<int> unreadNotificationCount() async {
    final data =
        await _api.getJson('notifications/unread-count', parse: (d) => d);
    if (data is Map) {
      final count = data['count'];
      if (count is int) return count;
      if (count is num) return count.toInt();
    }
    return 0;
  }

  /// Guardian notification history from `GET notifications`.
  Future<List<Map<String, dynamic>>> myNotifications({String? userId}) async {
    final data = await _api.getJson('notifications', parse: (d) => d);
    final rawList = data is List
        ? data
        : (data is Map && data['data'] is List ? data['data'] as List : const []);
    return rawList
        .whereType<Map>()
        .map((e) => _withNotificationReadState(Map<String, dynamic>.from(e), userId))
        .toList();
  }

  Future<void> markNotificationRead(String notificationId) async {
    await _api.patchJson(
      'notifications/$notificationId/read',
      body: const {},
      parse: (_) => null,
    );
  }

  Future<void> markAllNotificationsRead() async {
    await _api.patchJson(
      'notifications/read-all',
      body: const {},
      parse: (_) => null,
    );
  }

  Map<String, dynamic> _withNotificationReadState(
    Map<String, dynamic> n,
    String? userId,
  ) {
    final out = Map<String, dynamic>.from(n);
    if (out['isRead'] is bool) return out;
    if (userId == null || userId.isEmpty) {
      out['isRead'] = false;
      return out;
    }
    final unreadBy = out['unreadBy'];
    final unreadIds = <String>[];
    if (unreadBy is List) {
      for (final id in unreadBy) {
        unreadIds.add(id.toString());
      }
    }
    out['isRead'] = !unreadIds.contains(userId);
    return out;
  }
}
