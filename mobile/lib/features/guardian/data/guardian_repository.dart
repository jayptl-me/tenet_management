import '../../../core/network/api_client.dart';

class WardLeavesResult {
  const WardLeavesResult({
    required this.rows,
    this.sharingLevel,
    this.message,
  });

  final List<Map<String, dynamic>> rows;
  final String? sharingLevel;
  final String? message;
}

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

  /// Ward attendance with the response meta (U3): `sharingLevel` tells the
  /// screen whether an empty list means "nothing recorded" or "the resident
  /// has not shared attendance". `wardAttendance` above stays as-is.
  Future<({List<Map<String, dynamic>> rows, String? sharingLevel})>
      wardAttendanceMeta({
    String? fromDate,
    String? toDate,
    int limit = 100,
  }) async {
    final body = await _api.getJsonRaw(
      'guardians/me/ward/attendance',
      query: {
        'limit': limit,
        if (fromDate != null && fromDate.isNotEmpty) 'fromDate': fromDate,
        if (toDate != null && toDate.isNotEmpty) 'toDate': toDate,
      },
    );
    final data = body['data'];
    final rows = data is List
        ? data
            .whereType<Map>()
            .map((e) => Map<String, dynamic>.from(e))
            .toList()
        : <Map<String, dynamic>>[];
    final meta = body['meta'];
    return (
      rows: rows,
      sharingLevel: meta is Map ? meta['sharingLevel']?.toString() : null,
    );
  }

  Future<WardLeavesResult> wardLeaves({int limit = 100}) async {
    return _api.getJsonWithMeta(
      'guardians/me/ward/leaves',
      query: {'limit': limit},
      parse: (data, meta) {
        List<Map<String, dynamic>> rows = const [];
        if (data is List) {
          rows = data
              .whereType<Map>()
              .map((e) => Map<String, dynamic>.from(e))
              .toList();
        } else if (data is Map && data['data'] is List) {
          rows = (data['data'] as List)
              .whereType<Map>()
              .map((e) => Map<String, dynamic>.from(e))
              .toList();
        }
        return WardLeavesResult(
          rows: rows,
          sharingLevel: meta['sharingLevel']?.toString(),
          message: meta['message']?.toString(),
        );
      },
    );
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
}
