import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/network/api_client.dart';
import '../../auth/providers/auth_provider.dart';

final visitorRepositoryProvider = Provider<VisitorRepository>(
  (ref) => VisitorRepository(ref.watch(apiClientProvider)),
);

/// Visitor portal uses tenant-authenticated visitor APIs.
/// Standalone visitor desk reuses the same endpoints when a tenant is signed in.
class VisitorRepository {
  VisitorRepository(this._api);
  final ApiClient _api;

  Future<List<Map<String, dynamic>>> myVisitors() async {
    final data = await _api.getJson('visitors/my', parse: (d) => d);
    if (data is List) {
      return data
          .whereType<Map>()
          .map((e) => Map<String, dynamic>.from(e))
          .toList();
    }
    return const [];
  }

  Future<Map<String, dynamic>> createVisitor({
    String? tenantId,
    required String visitorName,
    required String visitorPhone,
    required String purpose,
    required String expectedArrival,
  }) async {
    final body = <String, dynamic>{
      'visitorName': visitorName,
      'visitorPhone': visitorPhone,
      'purpose': purpose,
      'expectedArrival': expectedArrival,
    };
    if (tenantId != null && tenantId.isNotEmpty) {
      body['tenantId'] = tenantId;
    }
    final data = await _api.postJson(
      'visitors',
      body: body,
      parse: (d) => d is Map ? Map<String, dynamic>.from(d) : <String, dynamic>{},
    );
    return data;
  }

  Future<Map<String, dynamic>> getById(String id) async {
    final data = await _api.getJson(
      'visitors/$id',
      parse: (d) => d is Map ? Map<String, dynamic>.from(d) : <String, dynamic>{},
    );
    return data;
  }

  Future<void> markArrive(String id) async {
    await _api.postJson('visitors/$id/arrive', body: {}, parse: (_) => null);
  }

  Future<void> markDepart(String id) async {
    await _api.postJson('visitors/$id/depart', body: {}, parse: (_) => null);
  }

  /// Cancel an expected visitor (tenant or admin). FSM: expected -> cancelled.
  Future<void> cancel(String id) async {
    await _api.postJson('visitors/$id/cancel', body: {}, parse: (_) => null);
  }
}
