import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/network/api_exception.dart';
import '../data/guardian_repository.dart';

// ── Ward Overview (shared by Ward & Guardian Profile) ───────

class GuardianWardNotifier extends AsyncNotifier<Map<String, dynamic>?> {
  @override
  Future<Map<String, dynamic>?> build() => _fetch();

  Future<Map<String, dynamic>?> _fetch() async {
    try {
      return await ref.read(guardianRepositoryProvider).ward();
    } on ApiException catch (e) {
      if (e.statusCode == 404) return null;
      rethrow;
    }
  }

  Future<void> refresh() async {
    state = const AsyncValue<Map<String, dynamic>?>.loading()
        .copyWithPrevious(state);
    state = await AsyncValue.guard(_fetch);
  }
}

final guardianWardProvider =
    AsyncNotifierProvider<GuardianWardNotifier, Map<String, dynamic>?>(
  GuardianWardNotifier.new,
);

// ── Ward Attendance ─────────────────────────────────────────

typedef GuardianAttendanceQuery = ({String? fromDate, String? toDate});

final guardianWardAttendanceProvider = FutureProvider.family<
    List<Map<String, dynamic>>, GuardianAttendanceQuery>((ref, query) {
  return ref.read(guardianRepositoryProvider).wardAttendance(
        limit: 100,
        fromDate: query.fromDate,
        toDate: query.toDate,
      );
});

// ── Guardian Notices ────────────────────────────────────────

class GuardianNoticesNotifier
    extends AsyncNotifier<List<Map<String, dynamic>>> {
  @override
  Future<List<Map<String, dynamic>>> build() => _fetch();

  Future<List<Map<String, dynamic>>> _fetch() {
    return ref.read(guardianRepositoryProvider).notices();
  }

  Future<void> refresh() async {
    state = const AsyncValue<List<Map<String, dynamic>>>.loading()
        .copyWithPrevious(state);
    state = await AsyncValue.guard(_fetch);
  }
}

final guardianNoticesProvider =
    AsyncNotifierProvider<GuardianNoticesNotifier, List<Map<String, dynamic>>>(
  GuardianNoticesNotifier.new,
);
