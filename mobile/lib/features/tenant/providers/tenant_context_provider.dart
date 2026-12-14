import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../auth/providers/auth_provider.dart';
import '../data/tenant_repository.dart';

/// Session-scoped tenant context cached across resident portal screens.
///
/// Holds `tenantId`, `roomId`, `floorId`, and stay metadata extracted from
/// `GET /tenants/:id` (whose populated `room` includes `floorId` and `floor`),
/// eliminating redundant `auth/me`, `tenants/:id`, and `rooms/:id` lookups.
class TenantContext {
  const TenantContext({
    this.tenantId,
    this.roomId,
    this.floorId,
    this.bedId,
    this.moveInDate,
    this.monthlyRent,
    this.depositPaid,
  });

  final String? tenantId;
  final String? roomId;
  final String? floorId;
  final String? bedId;
  final dynamic moveInDate;
  final num? monthlyRent;
  final num? depositPaid;

  bool get hasTenant => tenantId != null && tenantId!.isNotEmpty;
  bool get hasRoom => roomId != null && roomId!.isNotEmpty;
  bool get hasFloor => floorId != null && floorId!.isNotEmpty;
  bool get isEmpty => !hasTenant && !hasRoom && !hasFloor;

  factory TenantContext.fromProfile(
    String tenantId,
    Map<String, dynamic> profile,
  ) {
    final room = profile['room'];
    String? roomId;
    String? floorId;
    if (room is Map) {
      roomId = _nonEmpty(room['_id']) ?? _nonEmpty(room['id']);
      floorId = _nonEmpty(room['floorId']);
      if (floorId == null) {
        final floor = room['floor'];
        if (floor is Map) {
          floorId = _nonEmpty(floor['_id']) ?? _nonEmpty(floor['id']);
        }
      }
    }
    roomId ??= _nonEmpty(profile['roomId']);
    floorId ??= _nonEmpty(profile['floorId']);

    return TenantContext(
      tenantId: tenantId,
      roomId: roomId,
      floorId: floorId,
      bedId: _nonEmpty(profile['bedId']),
      moveInDate: profile['moveInDate'],
      monthlyRent: profile['monthlyRent'] as num?,
      depositPaid: profile['depositPaid'] as num?,
    );
  }

  static String? _nonEmpty(Object? value) {
    final s = value?.toString();
    return (s != null && s.isNotEmpty) ? s : null;
  }
}

class TenantContextNotifier extends StateNotifier<TenantContext> {
  TenantContextNotifier(this._ref) : super(const TenantContext());

  final Ref _ref;

  /// Seed the cache from a `GET /tenants/:id` profile already fetched by a
  /// screen (for example `TenantHomeScreen`).
  void cacheFromProfile(String tenantId, Map<String, dynamic> profile) {
    if (tenantId.isEmpty) return;
    state = TenantContext.fromProfile(tenantId, profile);
  }

  /// Clear cached identifiers (called on logout, account switch, or stale
  /// room/floor transfer errors).
  void clear() {
    if (!mounted) return;
    state = const TenantContext();
  }

  /// Resolve `tenantId`, `roomId`, and `floorId` from the session cache,
  /// fetching `GET /tenants/:id` only on a cold cache or when [forceRefresh]
  /// is true. Never calls `GET /auth/me` when `authProvider` already holds
  /// `tenantId`.
  Future<TenantContext> resolve({
    bool forceRefresh = false,
    bool requireFloor = false,
    bool requireRoom = false,
  }) async {
    final tenantId = await _ref.read(authProvider.notifier).ensureTenantId();
    if (!mounted) return const TenantContext();
    if (tenantId == null || tenantId.isEmpty) {
      state = const TenantContext();
      return state;
    }

    if (!forceRefresh && state.tenantId == tenantId) {
      final satisfied = requireFloor
          ? state.hasFloor
          : requireRoom
              ? state.hasRoom
              : (state.hasRoom || state.hasFloor);
      if (satisfied) {
        return state;
      }
    }

    final repo = _ref.read(tenantRepositoryProvider);
    final profile = await repo.tenantProfile(tenantId);
    if (!mounted) return const TenantContext();
    if (profile == null) {
      state = TenantContext(tenantId: tenantId);
      return state;
    }

    state = TenantContext.fromProfile(tenantId, profile);
    return state;
  }
}

final tenantContextProvider =
    StateNotifierProvider<TenantContextNotifier, TenantContext>((ref) {
  final notifier = TenantContextNotifier(ref);

  // Invalidate cached identifiers whenever the user logs out or switches
  // accounts/tenants so stale IDs never persist across sessions.
  ref.listen<AuthState>(authProvider, (previous, next) {
    final prevUserId = previous?.user?.id;
    final nextUserId = next.user?.id;
    final prevTenantId = previous?.user?.tenantId;
    final nextTenantId = next.user?.tenantId;
    if (!next.isAuthenticated ||
        (prevUserId != null && prevUserId != nextUserId) ||
        (prevTenantId != null &&
            nextTenantId != null &&
            prevTenantId != nextTenantId)) {
      notifier.clear();
    }
  });

  return notifier;
});
