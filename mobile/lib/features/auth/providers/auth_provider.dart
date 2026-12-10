import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/config/env.dart';
import '../../../core/models/user.dart';
import '../../../core/network/api_client.dart';
import '../../../core/network/api_exception.dart';
import '../../../core/storage/token_storage.dart';
import '../data/auth_repository.dart';

final tokenStorageProvider = Provider<TokenStorage>((ref) => TokenStorage());

final apiClientProvider = Provider<ApiClient>((ref) {
  final storage = ref.watch(tokenStorageProvider);
  final refreshHelper = DioRefreshHelper(storage);
  return ApiClient(
    storage: storage,
    onRefresh: () async {
      final refresh = await storage.readRefreshToken();
      if (refresh == null || refresh.isEmpty) return null;
      return refreshHelper.refresh(refresh);
    },
  );
});

/// Lightweight reusable helper to avoid circular provider deps and per-401 allocations on refresh.
class DioRefreshHelper {
  DioRefreshHelper(this.storage, {Dio? dio})
      : _dio = dio ??
            Dio(
              BaseOptions(
                baseUrl: Env.apiBaseUrl,
                connectTimeout: const Duration(seconds: 20),
                receiveTimeout: const Duration(seconds: 30),
                headers: const {
                  'Content-Type': 'application/json',
                  'Accept': 'application/json',
                },
              ),
            );

  final TokenStorage storage;
  final Dio _dio;

  Future<String?> refresh(String refreshToken) async {
    try {
      final res = await _dio.post<dynamic>(
        '/auth/refresh',
        data: {'refreshToken': refreshToken},
      );
      final body = res.data;
      if (body is! Map || body['success'] == false) return null;
      final rawData = body.containsKey('data') ? body['data'] : body;
      if (rawData is! Map) return null;
      final access = rawData['accessToken'] as String? ?? '';
      final nextRefresh = rawData['refreshToken'] as String? ?? refreshToken;
      if (access.isEmpty) return null;
      await storage.saveTokens(
        AuthTokens(accessToken: access, refreshToken: nextRefresh),
      );
      return access;
    } catch (_) {
      return null;
    }
  }
}

final authRepositoryProvider = Provider<AuthRepository>((ref) {
  return AuthRepository(
    api: ref.watch(apiClientProvider),
    storage: ref.watch(tokenStorageProvider),
  );
});

class AuthState {
  const AuthState({
    this.user,
    this.isLoading = true,
    this.error,
  });

  final AppUser? user;
  final bool isLoading;
  final String? error;

  bool get isAuthenticated => user != null;

  AuthState copyWith({
    AppUser? user,
    bool? isLoading,
    String? error,
    bool clearUser = false,
    bool clearError = false,
  }) {
    return AuthState(
      user: clearUser ? null : (user ?? this.user),
      isLoading: isLoading ?? this.isLoading,
      error: clearError ? null : (error ?? this.error),
    );
  }
}

class AuthNotifier extends StateNotifier<AuthState> {
  AuthNotifier(this._repo) : super(const AuthState()) {
    restore();
  }

  final AuthRepository _repo;

  Future<void> restore() async {
    state = state.copyWith(isLoading: true, clearError: true);
    try {
      final session = await _repo.restoreSession();
      if (session == null) {
        state = const AuthState(isLoading: false);
        return;
      }
      try {
        final user = await _repo.me();
        state = AuthState(user: user, isLoading: false);
      } catch (_) {
        await _repo.logout();
        state = const AuthState(isLoading: false);
      }
    } catch (_) {
      state = const AuthState(isLoading: false);
    }
  }

  Future<void> login(String email, String password) async {
    state = state.copyWith(isLoading: true, clearError: true);
    try {
      final session = await _repo.login(email: email, password: password);
      state = AuthState(user: session.user, isLoading: false);
    } on ApiException catch (e) {
      state = AuthState(isLoading: false, error: e.message);
      rethrow;
    } catch (e) {
      final msg = e.toString().replaceFirst('Exception: ', '');
      state = AuthState(isLoading: false, error: msg);
      rethrow;
    }
  }

  /// Refresh the current user from /auth/me.
  /// Used to self-heal stale user data (e.g. missing tenantId).
  Future<void> refreshUser() async {
    try {
      final user = await _repo.me();
      if (!mounted) return;
      state = state.copyWith(user: user, isLoading: false, clearError: true);
    } catch (_) {
      // Keep existing state on refresh failure
    }
  }

  /// Return linked tenantId, refreshing /auth/me once if missing (legacy JWT).
  Future<String?> ensureTenantId() async {
    final current = state.user?.tenantId;
    if (current != null && current.isNotEmpty) return current;
    await refreshUser();
    final healed = state.user?.tenantId;
    if (healed != null && healed.isNotEmpty) return healed;
    return null;
  }

  Future<void> logout() async {
    await _repo.logout();
    state = const AuthState(isLoading: false);
  }
}

final authProvider = StateNotifierProvider<AuthNotifier, AuthState>((ref) {
  return AuthNotifier(ref.watch(authRepositoryProvider));
});
