import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/network/api_exception.dart';
import '../../auth/providers/auth_provider.dart';
import '../data/tenant_repository.dart';

/// Helper to resolve the signed-in tenantId from [authProvider], falling back
/// to `ensureTenantId()` only when the JWT payload lacked it.
Future<String?> _resolveTenantId(Ref ref) async {
  final current = ref.read(authProvider).user?.tenantId;
  if (current != null && current.isNotEmpty) return current;
  return ref.read(authProvider.notifier).ensureTenantId();
}

// ── Profile ─────────────────────────────────────────────────

class TenantProfileNotifier extends AsyncNotifier<Map<String, dynamic>?> {
  @override
  Future<Map<String, dynamic>?> build() => _fetch();

  Future<Map<String, dynamic>?> _fetch() async {
    final tenantId = await _resolveTenantId(ref);
    if (tenantId == null || tenantId.isEmpty) return null;
    return ref.read(tenantRepositoryProvider).tenantProfile(tenantId);
  }

  /// Stale-while-revalidate refresh.
  Future<void> refresh() async {
    state = const AsyncValue<Map<String, dynamic>?>.loading()
        .copyWithPrevious(state);
    state = await AsyncValue.guard(_fetch);
  }

  /// Update cached profile immediately after self-service edits or KYC upload.
  void setProfile(Map<String, dynamic> updated) {
    state = AsyncValue.data(updated);
  }
}

final tenantProfileProvider =
    AsyncNotifierProvider<TenantProfileNotifier, Map<String, dynamic>?>(
  TenantProfileNotifier.new,
);

// ── Invoices ────────────────────────────────────────────────

class TenantInvoicesNotifier extends AsyncNotifier<List<Map<String, dynamic>>> {
  @override
  Future<List<Map<String, dynamic>>> build() => _fetch();

  Future<List<Map<String, dynamic>>> _fetch() {
    return ref.read(tenantRepositoryProvider).myInvoices();
  }

  Future<void> refresh() async {
    state = const AsyncValue<List<Map<String, dynamic>>>.loading()
        .copyWithPrevious(state);
    state = await AsyncValue.guard(_fetch);
  }
}

final tenantInvoicesProvider =
    AsyncNotifierProvider<TenantInvoicesNotifier, List<Map<String, dynamic>>>(
  TenantInvoicesNotifier.new,
);

class InvoiceDetailData {
  const InvoiceDetailData({
    required this.invoice,
    this.electricityReading,
  });

  final Map<String, dynamic>? invoice;
  final Map<String, dynamic>? electricityReading;
}

final tenantInvoiceDetailProvider =
    FutureProvider.family<InvoiceDetailData, String>((ref, invoiceId) async {
  final repo = ref.read(tenantRepositoryProvider);
  final data = await repo.invoiceDetail(invoiceId);
  Map<String, dynamic>? elecReading;
  final month = data?['month']?.toString();
  if (month != null && month.isNotEmpty) {
    try {
      final elecData = await repo.myElectricityReadings(month: month);
      final readings = elecData?['readings'];
      if (readings is List && readings.isNotEmpty && readings.first is Map) {
        elecReading = Map<String, dynamic>.from(readings.first as Map);
      }
    } catch (_) {
      // best-effort
    }
  }
  return InvoiceDetailData(invoice: data, electricityReading: elecReading);
});

// ── Payments & QR ───────────────────────────────────────────

class TenantPaymentsNotifier extends AsyncNotifier<List<Map<String, dynamic>>> {
  @override
  Future<List<Map<String, dynamic>>> build() => _fetch();

  Future<List<Map<String, dynamic>>> _fetch() {
    return ref.read(tenantRepositoryProvider).myPayments();
  }

  Future<void> refresh() async {
    state = const AsyncValue<List<Map<String, dynamic>>>.loading()
        .copyWithPrevious(state);
    state = await AsyncValue.guard(_fetch);
  }
}

final tenantPaymentsProvider =
    AsyncNotifierProvider<TenantPaymentsNotifier, List<Map<String, dynamic>>>(
  TenantPaymentsNotifier.new,
);

final tenantPaymentQrProvider =
    FutureProvider.family<Map<String, dynamic>?, String>((ref, invoiceId) {
  return ref.read(tenantRepositoryProvider).paymentQrCode(invoiceId);
});

// ── Complaints ──────────────────────────────────────────────

class TenantComplaintsNotifier
    extends AsyncNotifier<List<Map<String, dynamic>>> {
  @override
  Future<List<Map<String, dynamic>>> build() => _fetch();

  Future<List<Map<String, dynamic>>> _fetch() {
    return ref.read(tenantRepositoryProvider).myComplaints();
  }

  Future<void> refresh() async {
    state = const AsyncValue<List<Map<String, dynamic>>>.loading()
        .copyWithPrevious(state);
    state = await AsyncValue.guard(_fetch);
  }
}

final tenantComplaintsProvider =
    AsyncNotifierProvider<TenantComplaintsNotifier, List<Map<String, dynamic>>>(
  TenantComplaintsNotifier.new,
);

final tenantComplaintDetailProvider =
    FutureProvider.family<Map<String, dynamic>?, String>((ref, complaintId) {
  return ref.read(tenantRepositoryProvider).complaintDetail(complaintId);
});

// ── Notifications ───────────────────────────────────────────

class TenantUnreadNotificationsCountNotifier extends AsyncNotifier<int> {
  @override
  Future<int> build() => _fetch();

  Future<int> _fetch() async {
    try {
      return await ref.read(tenantRepositoryProvider).unreadNotificationCount();
    } catch (_) {
      return 0;
    }
  }

  Future<void> refresh() async {
    state = const AsyncValue<int>.loading().copyWithPrevious(state);
    state = await AsyncValue.guard(_fetch);
  }

  void decrement() {
    final current = state.valueOrNull ?? 0;
    if (current > 0) {
      state = AsyncValue.data(current - 1);
    }
  }

  void resetZero() {
    state = const AsyncValue.data(0);
  }
}

final tenantUnreadNotificationsCountProvider =
    AsyncNotifierProvider<TenantUnreadNotificationsCountNotifier, int>(
  TenantUnreadNotificationsCountNotifier.new,
);

class TenantNotificationsNotifier
    extends AsyncNotifier<List<Map<String, dynamic>>> {
  @override
  Future<List<Map<String, dynamic>>> build() => _fetch();

  Future<List<Map<String, dynamic>>> _fetch() {
    final userId = ref.read(authProvider).user?.id;
    return ref.read(tenantRepositoryProvider).myNotifications(userId: userId);
  }

  Future<void> refresh() async {
    state = const AsyncValue<List<Map<String, dynamic>>>.loading()
        .copyWithPrevious(state);
    state = await AsyncValue.guard(_fetch);
  }

  String? _idOf(Map<String, dynamic> n) {
    final id = (n['id'] ?? n['_id'])?.toString() ?? '';
    return id.isEmpty ? null : id;
  }

  Future<void> markRead(String id) async {
    if (id.isEmpty) return;
    await ref.read(tenantRepositoryProvider).markNotificationRead(id);
    final current = state.valueOrNull;
    if (current != null) {
      state = AsyncValue.data(
        current.map((n) {
          if (_idOf(n) == id) return {...n, 'isRead': true};
          return n;
        }).toList(),
      );
    }
    ref.read(tenantUnreadNotificationsCountProvider.notifier).decrement();
  }

  Future<void> markAllRead() async {
    await ref.read(tenantRepositoryProvider).markAllNotificationsRead();
    final current = state.valueOrNull;
    if (current != null) {
      state = AsyncValue.data(
        current.map((n) => {...n, 'isRead': true}).toList(),
      );
    }
    ref.read(tenantUnreadNotificationsCountProvider.notifier).resetZero();
  }
}

final tenantNotificationsProvider = AsyncNotifierProvider<
    TenantNotificationsNotifier, List<Map<String, dynamic>>>(
  TenantNotificationsNotifier.new,
);

// ── Room Details ────────────────────────────────────────────

class TenantRoomDetailsNotifier extends AsyncNotifier<Map<String, dynamic>?> {
  @override
  Future<Map<String, dynamic>?> build() => _fetch();

  Future<Map<String, dynamic>?> _fetch() async {
    final tenantId = await _resolveTenantId(ref);
    final profile = await ref.read(tenantProfileProvider.future);
    return ref.read(tenantRepositoryProvider).myRoomDetails(tenantId, profile);
  }

  Future<void> refresh() async {
    state = const AsyncValue<Map<String, dynamic>?>.loading()
        .copyWithPrevious(state);
    state = await AsyncValue.guard(_fetch);
  }
}

final tenantRoomDetailsProvider =
    AsyncNotifierProvider<TenantRoomDetailsNotifier, Map<String, dynamic>?>(
  TenantRoomDetailsNotifier.new,
);

// ── Services / Amenities ────────────────────────────────────

class TenantServicesNotifier extends AsyncNotifier<List<Map<String, dynamic>>> {
  @override
  Future<List<Map<String, dynamic>>> build() => _fetch();

  Future<List<Map<String, dynamic>>> _fetch() async {
    final repo = ref.read(tenantRepositoryProvider);
    final profile = await ref.read(tenantProfileProvider.future);
    String? floorId = TenantRepository.extractFloorId(profile);
    if (floorId == null || floorId.isEmpty) {
      final tenantId = await _resolveTenantId(ref);
      floorId = await repo.myFloorId(tenantId, profile);
    }
    if (floorId == null || floorId.isEmpty) {
      throw Exception('Floor information not found. Contact the PG manager.');
    }
    return repo.floorServices(floorId);
  }

  Future<void> refresh() async {
    state = const AsyncValue<List<Map<String, dynamic>>>.loading()
        .copyWithPrevious(state);
    state = await AsyncValue.guard(_fetch);
  }
}

final tenantServicesProvider =
    AsyncNotifierProvider<TenantServicesNotifier, List<Map<String, dynamic>>>(
  TenantServicesNotifier.new,
);

// ── Washing Machines ────────────────────────────────────────

class WashingMachinesData {
  const WashingMachinesData({
    required this.machines,
    this.floorInfo,
  });

  final List<Map<String, dynamic>> machines;
  final Map<String, dynamic>? floorInfo;
}

class TenantWashingMachinesNotifier extends AsyncNotifier<WashingMachinesData> {
  @override
  Future<WashingMachinesData> build() => _fetch();

  Future<WashingMachinesData> _fetch() async {
    final repo = ref.read(tenantRepositoryProvider);

    List<Map<String, dynamic>> machines = [];
    try {
      machines = await repo.myWashingMachines();
    } on ApiException catch (e) {
      if (e.isFeatureDisabled) rethrow;
      machines = [];
    } catch (_) {
      machines = [];
    }

    if (machines.isEmpty) {
      final profile = await ref.read(tenantProfileProvider.future);
      String? floorId = TenantRepository.extractFloorId(profile);
      if (floorId == null || floorId.isEmpty) {
        final tenantId = await _resolveTenantId(ref);
        floorId = await repo.myFloorId(tenantId, profile);
      }
      if (floorId == null || floorId.isEmpty) {
        throw Exception(
          'Could not determine your floor. Contact the PG manager.',
        );
      }

      final data = await repo.floorWashingMachines(floorId);
      final floorInfo = data?['floor'] is Map
          ? Map<String, dynamic>.from(data!['floor'] as Map)
          : null;
      final rawMachines = data?['machines'];
      final parsed = rawMachines is List
          ? rawMachines
              .whereType<Map>()
              .map((e) => Map<String, dynamic>.from(e))
              .toList()
          : <Map<String, dynamic>>[];
      return WashingMachinesData(machines: parsed, floorInfo: floorInfo);
    }

    return WashingMachinesData(machines: machines);
  }

  Future<void> refresh() async {
    state = const AsyncValue<WashingMachinesData>.loading()
        .copyWithPrevious(state);
    state = await AsyncValue.guard(_fetch);
  }
}

final tenantWashingMachinesProvider =
    AsyncNotifierProvider<TenantWashingMachinesNotifier, WashingMachinesData>(
  TenantWashingMachinesNotifier.new,
);

// ── Electricity ─────────────────────────────────────────────

class TenantElectricityNotifier extends AsyncNotifier<Map<String, dynamic>?> {
  @override
  Future<Map<String, dynamic>?> build() => _fetch();

  Future<Map<String, dynamic>?> _fetch() {
    return ref.read(tenantRepositoryProvider).myElectricityReadings();
  }

  Future<void> refresh() async {
    state = const AsyncValue<Map<String, dynamic>?>.loading()
        .copyWithPrevious(state);
    state = await AsyncValue.guard(_fetch);
  }
}

final tenantElectricityProvider =
    AsyncNotifierProvider<TenantElectricityNotifier, Map<String, dynamic>?>(
  TenantElectricityNotifier.new,
);

// ── Laundry Slots ───────────────────────────────────────────

class TenantLaundrySlotsNotifier
    extends AsyncNotifier<List<Map<String, dynamic>>> {
  @override
  Future<List<Map<String, dynamic>>> build() => _fetch();

  Future<List<Map<String, dynamic>>> _fetch() {
    return ref.read(tenantRepositoryProvider).laundrySlots();
  }

  Future<void> refresh() async {
    state = const AsyncValue<List<Map<String, dynamic>>>.loading()
        .copyWithPrevious(state);
    state = await AsyncValue.guard(_fetch);
  }
}

final tenantLaundrySlotsProvider = AsyncNotifierProvider<
    TenantLaundrySlotsNotifier, List<Map<String, dynamic>>>(
  TenantLaundrySlotsNotifier.new,
);

// ── Leaves ──────────────────────────────────────────────────

class TenantLeavesNotifier extends AsyncNotifier<List<Map<String, dynamic>>> {
  @override
  Future<List<Map<String, dynamic>>> build() => _fetch();

  Future<List<Map<String, dynamic>>> _fetch() {
    return ref.read(tenantRepositoryProvider).myLeaves();
  }

  Future<void> refresh() async {
    state = const AsyncValue<List<Map<String, dynamic>>>.loading()
        .copyWithPrevious(state);
    state = await AsyncValue.guard(_fetch);
  }
}

final tenantLeavesProvider =
    AsyncNotifierProvider<TenantLeavesNotifier, List<Map<String, dynamic>>>(
  TenantLeavesNotifier.new,
);

// ── Meals & Feedback ────────────────────────────────────────

class MealsBundle {
  const MealsBundle({
    this.todayMenu,
    required this.weeklyMenus,
  });

  final Map<String, dynamic>? todayMenu;
  final List<Map<String, dynamic>> weeklyMenus;
}

class TenantMealsNotifier extends AsyncNotifier<MealsBundle> {
  @override
  Future<MealsBundle> build() => _fetch();

  Future<MealsBundle> _fetch() async {
    final repo = ref.read(tenantRepositoryProvider);
    final results = await Future.wait([
      repo.todayMenu().catchError((_) => null),
      repo.weeklyMenus().catchError((_) => <Map<String, dynamic>>[]),
    ]);
    return MealsBundle(
      todayMenu: results[0] as Map<String, dynamic>?,
      weeklyMenus: results[1] as List<Map<String, dynamic>>,
    );
  }

  Future<void> refresh() async {
    state = const AsyncValue<MealsBundle>.loading().copyWithPrevious(state);
    state = await AsyncValue.guard(_fetch);
  }
}

final tenantMealsProvider =
    AsyncNotifierProvider<TenantMealsNotifier, MealsBundle>(
  TenantMealsNotifier.new,
);

class TenantMealFeedbackNotifier
    extends AsyncNotifier<List<Map<String, dynamic>>> {
  @override
  Future<List<Map<String, dynamic>>> build() => _fetch();

  Future<List<Map<String, dynamic>>> _fetch() {
    return ref.read(tenantRepositoryProvider).myMealFeedback();
  }

  Future<void> refresh() async {
    state = const AsyncValue<List<Map<String, dynamic>>>.loading()
        .copyWithPrevious(state);
    state = await AsyncValue.guard(_fetch);
  }
}

final tenantMealFeedbackProvider = AsyncNotifierProvider<
    TenantMealFeedbackNotifier, List<Map<String, dynamic>>>(
  TenantMealFeedbackNotifier.new,
);

// ── Attendance ──────────────────────────────────────────────

class TenantAttendanceNotifier
    extends AsyncNotifier<List<Map<String, dynamic>>> {
  @override
  Future<List<Map<String, dynamic>>> build() => _fetch();

  Future<List<Map<String, dynamic>>> _fetch() {
    return ref.read(tenantRepositoryProvider).myAttendance(limit: 100);
  }

  Future<void> refresh() async {
    state = const AsyncValue<List<Map<String, dynamic>>>.loading()
        .copyWithPrevious(state);
    state = await AsyncValue.guard(_fetch);
  }
}

final tenantAttendanceProvider = AsyncNotifierProvider<
    TenantAttendanceNotifier, List<Map<String, dynamic>>>(
  TenantAttendanceNotifier.new,
);

// ── Notices ─────────────────────────────────────────────────

class TenantNoticesNotifier extends AsyncNotifier<List<Map<String, dynamic>>> {
  @override
  Future<List<Map<String, dynamic>>> build() => _fetch();

  Future<List<Map<String, dynamic>>> _fetch() {
    return ref.read(tenantRepositoryProvider).notices();
  }

  Future<void> refresh() async {
    state = const AsyncValue<List<Map<String, dynamic>>>.loading()
        .copyWithPrevious(state);
    state = await AsyncValue.guard(_fetch);
  }
}

final tenantNoticesProvider =
    AsyncNotifierProvider<TenantNoticesNotifier, List<Map<String, dynamic>>>(
  TenantNoticesNotifier.new,
);
