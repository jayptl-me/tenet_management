import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/network/api_client.dart';
import '../../auth/providers/auth_provider.dart';
import '../models/models.dart';

final visitorRepositoryProvider = Provider<VisitorRepository>(
  (ref) => VisitorRepository(ref.watch(apiClientProvider)),
);

/// Visitor portal uses tenant-authenticated visitor APIs.
/// Standalone visitor desk reuses the same endpoints when a tenant is signed in.
class VisitorRepository {
  VisitorRepository(this._api);
  final ApiClient _api;

  Future<List<Visitor>> myVisitors() async {
    final data = await _api.getJson<dynamic>('visitors/my', parse: (d) => d);
    if (data is List) {
      return data
          .whereType<Map<dynamic, dynamic>>()
          .map((e) => Visitor.fromJson(Map<String, dynamic>.from(e)))
          .toList();
    }
    return const [];
  }

  Future<Visitor> createVisitor({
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
    final data = await _api.postJson<Map<String, dynamic>>(
      'visitors',
      body: body,
      parse: (d) =>
          d is Map ? Map<String, dynamic>.from(d) : <String, dynamic>{},
    );
    return Visitor.fromJson(data);
  }

  Future<Visitor?> getById(String id) async {
    final data = await _api.getJson<dynamic>(
      'visitors/$id',
      parse: (d) => d,
    );
    if (data is Map && data.isNotEmpty) {
      return Visitor.fromJson(Map<String, dynamic>.from(data));
    }
    return null;
  }

  Future<void> markArrive(String id) async {
    await _api.postJson<void>(
      'visitors/$id/arrive',
      body: const <String, dynamic>{},
      parse: (_) {},
    );
  }

  Future<void> markDepart(String id) async {
    await _api.postJson<void>(
      'visitors/$id/depart',
      body: const <String, dynamic>{},
      parse: (_) {},
    );
  }

  /// Cancel an expected visitor (tenant or admin). FSM: expected -> cancelled.
  Future<void> cancel(String id) async {
    await _api.postJson<void>(
      'visitors/$id/cancel',
      body: const <String, dynamic>{},
      parse: (_) {},
    );
  }
}
