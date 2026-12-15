import '../../../core/network/api_client.dart';
import '../../../core/network/paginated_response.dart';

class GuardianRepository {
  GuardianRepository(this._api);
  final ApiClient _api;

  Future<Map<String, dynamic>?> ward() async {
    final data = await _api.getJson('guardians/me/ward', parse: (d) => d);
    if (data is Map) return Map<String, dynamic>.from(data);
    return null;
  }

  Future<PaginatedResponse<Map<String, dynamic>>> wardAttendance({
    String? fromDate,
    String? toDate,
    int page = 1,
    int limit = 100,
  }) async {
    return _getPaginatedMaps(
      'guardians/me/ward/attendance',
      query: {
        'page': page < 1 ? 1 : page,
        'limit': limit.clamp(1, 100),
        if (fromDate != null && fromDate.isNotEmpty) 'fromDate': fromDate,
        if (toDate != null && toDate.isNotEmpty) 'toDate': toDate,
      },
    );
  }

  /// Ward attendance with the response meta (U3): `sharingLevel` tells the
  /// screen whether an empty list means "nothing recorded" or "the resident
  /// has not shared attendance". `wardAttendance` above also preserves
  /// `sharingLevel` in `meta.extra`.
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

  Future<PaginatedResponse<Map<String, dynamic>>> wardLeaves({
    int page = 1,
    int limit = 100,
  }) async {
    return _getPaginatedMaps(
      'guardians/me/ward/leaves',
      query: {
        'page': page < 1 ? 1 : page,
        'limit': limit.clamp(1, 100),
      },
    );
  }

  /// Portal notice feed (API resolves ward floor/room for guardians).
  Future<PaginatedResponse<Map<String, dynamic>>> notices({
    int page = 1,
    int limit = 20,
  }) async {
    return _getPaginatedMaps(
      'notices',
      query: {
        'page': page < 1 ? 1 : page,
        'limit': limit.clamp(1, 100),
      },
    );
  }

  Future<PaginatedResponse<Map<String, dynamic>>> _getPaginatedMaps(
    String path, {
    Map<String, dynamic>? query,
  }) async {
    final response = await _api.getPaginatedJson<Map<String, dynamic>?>(
      path,
      query: query,
      parseItem: (item) => item is Map ? Map<String, dynamic>.from(item) : null,
    );
    final maps = response.items.whereType<Map<String, dynamic>>().toList(
          growable: false,
        );
    return PaginatedResponse<Map<String, dynamic>>(
      items: maps,
      meta: response.meta,
    );
  }
}
