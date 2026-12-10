import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../data/visitor_repository.dart';

// ── My Visitors (shared by VisitorHomeScreen & TenantVisitorsTabScreen) ──

class MyVisitorsNotifier extends AsyncNotifier<List<Map<String, dynamic>>> {
  @override
  Future<List<Map<String, dynamic>>> build() => _fetch();

  Future<List<Map<String, dynamic>>> _fetch() {
    return ref.read(visitorRepositoryProvider).myVisitors();
  }

  Future<void> refresh() async {
    state = const AsyncValue<List<Map<String, dynamic>>>.loading()
        .copyWithPrevious(state);
    state = await AsyncValue.guard(_fetch);
  }
}

final myVisitorsProvider =
    AsyncNotifierProvider<MyVisitorsNotifier, List<Map<String, dynamic>>>(
  MyVisitorsNotifier.new,
);

// ── Single Visitor Status / Pass ────────────────────────────

final visitorDetailProvider =
    FutureProvider.family<Map<String, dynamic>, String>((ref, id) {
  return ref.read(visitorRepositoryProvider).getById(id);
});
