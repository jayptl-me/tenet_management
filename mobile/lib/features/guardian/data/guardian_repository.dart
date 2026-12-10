import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/network/api_client.dart';
import '../../auth/providers/auth_provider.dart';
import '../../shared/models/models.dart';
import '../models/models.dart';

final guardianRepositoryProvider = Provider<GuardianRepository>(
  (ref) => GuardianRepository(ref.watch(apiClientProvider)),
);

class GuardianRepository {
  GuardianRepository(this._api);
  final ApiClient _api;

  Future<WardOverview?> ward() async {
    final data =
        await _api.getJson<dynamic>('guardians/me/ward', parse: (d) => d);
    if (data is Map) {
      return WardOverview.fromJson(Map<String, dynamic>.from(data));
    }
    return null;
  }

  Future<List<AttendanceRecord>> wardAttendance({
    String? fromDate,
    String? toDate,
    int limit = 100,
  }) async {
    final data = await _api.getJson<dynamic>(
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
          .whereType<Map<dynamic, dynamic>>()
          .map((e) => AttendanceRecord.fromJson(Map<String, dynamic>.from(e)))
          .toList();
    }
    if (data is Map && data['data'] is List) {
      return (data['data'] as List<dynamic>)
          .whereType<Map<dynamic, dynamic>>()
          .map((e) => AttendanceRecord.fromJson(Map<String, dynamic>.from(e)))
          .toList();
    }
    return const [];
  }

  /// Portal notice feed (API resolves ward floor/room for guardians).
  /// API returns a {success, data} wrapper -- unwrap the list like wardAttendance does.
  Future<List<Notice>> notices() async {
    final data = await _api.getJson<dynamic>('notices', parse: (d) => d);
    if (data is Map && data['data'] is List) {
      return (data['data'] as List<dynamic>)
          .whereType<Map<dynamic, dynamic>>()
          .map((e) => Notice.fromJson(Map<String, dynamic>.from(e)))
          .toList();
    }
    if (data is List) {
      return data
          .whereType<Map<dynamic, dynamic>>()
          .map((e) => Notice.fromJson(Map<String, dynamic>.from(e)))
          .toList();
    }
    return const [];
  }
}
