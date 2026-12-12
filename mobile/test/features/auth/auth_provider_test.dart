import 'dart:async';

import 'package:flutter_test/flutter_test.dart';
import 'package:mocktail/mocktail.dart';
import 'package:tenet_pg_portal/core/models/user.dart';
import 'package:tenet_pg_portal/core/network/api_exception.dart';
import 'package:tenet_pg_portal/features/auth/data/auth_repository.dart';
import 'package:tenet_pg_portal/features/auth/providers/auth_provider.dart';

class _MockAuthRepository extends Mock implements AuthRepository {}

AppUser _tenantUser({
  String id = 'u-1',
  String name = 'Aarav',
  String? tenantId = 't-1',
}) =>
    AppUser(
      id: id,
      name: name,
      email: 'aarav@example.com',
      phone: '9999999999',
      role: AppRole.tenant,
      isActive: true,
      tenantId: tenantId,
    );

AuthSession _session(AppUser user) => AuthSession(
      user: user,
      tokens: const AuthTokens(
        accessToken: 'access-1',
        refreshToken: 'refresh-1',
      ),
    );

Future<void> _flushMicrotasks() => Future<void>.delayed(Duration.zero);

void main() {
  late _MockAuthRepository mockRepo;

  setUp(() {
    mockRepo = _MockAuthRepository();
    when(() => mockRepo.restoreSession()).thenAnswer((_) async => null);
    when(() => mockRepo.logout()).thenAnswer((_) async {});
  });

  group('restore', () {
    test('sets unauthenticated state when no cached session exists', () async {
      final completer = Completer<AuthSession?>();
      when(() => mockRepo.restoreSession()).thenAnswer((_) => completer.future);

      final notifier = AuthNotifier(mockRepo);
      addTearDown(notifier.dispose);

      expect(notifier.state.isLoading, isTrue);
      expect(notifier.state.user, isNull);

      completer.complete(null);
      await _flushMicrotasks();

      expect(notifier.state.isLoading, isFalse);
      expect(notifier.state.user, isNull);
      expect(notifier.state.isAuthenticated, isFalse);
      verifyNever(() => mockRepo.me());
      verifyNever(() => mockRepo.logout());
    });

    test('validates saved session via /auth/me and stores refreshed user',
        () async {
      final cachedUser = _tenantUser(name: 'Cached Name');
      final freshUser = _tenantUser(name: 'Fresh Name', tenantId: 't-2');
      when(() => mockRepo.restoreSession())
          .thenAnswer((_) async => _session(cachedUser));
      when(() => mockRepo.me()).thenAnswer((_) async => freshUser);

      final notifier = AuthNotifier(mockRepo);
      addTearDown(notifier.dispose);
      await _flushMicrotasks();

      expect(notifier.state.isLoading, isFalse);
      expect(notifier.state.user, freshUser);
      expect(notifier.state.isAuthenticated, isTrue);
      verify(() => mockRepo.me()).called(1);
      verifyNever(() => mockRepo.logout());
    });

    test('calls logout and clears auth state when /auth/me fails', () async {
      when(() => mockRepo.restoreSession())
          .thenAnswer((_) async => _session(_tenantUser()));
      when(() => mockRepo.me())
          .thenThrow(ApiException(message: 'Unauthorized', statusCode: 401));

      final notifier = AuthNotifier(mockRepo);
      addTearDown(notifier.dispose);
      await _flushMicrotasks();

      expect(notifier.state.isLoading, isFalse);
      expect(notifier.state.user, isNull);
      verify(() => mockRepo.logout()).called(1);
    });

    test('falls back to unauthenticated state when restoreSession throws',
        () async {
      when(() => mockRepo.restoreSession())
          .thenThrow(Exception('Storage read error'));

      final notifier = AuthNotifier(mockRepo);
      addTearDown(notifier.dispose);
      await _flushMicrotasks();

      expect(notifier.state.isLoading, isFalse);
      expect(notifier.state.user, isNull);
    });
  });

  group('login', () {
    test('sets authenticated user on success', () async {
      final user = _tenantUser();
      when(
        () => mockRepo.login(
          email: 'aarav@example.com',
          password: 'Password1!',
        ),
      ).thenAnswer((_) async => _session(user));

      final notifier = AuthNotifier(mockRepo);
      addTearDown(notifier.dispose);
      await _flushMicrotasks();

      await notifier.login('aarav@example.com', 'Password1!');

      expect(notifier.state.isLoading, isFalse);
      expect(notifier.state.user, user);
      expect(notifier.state.error, isNull);
    });

    test('stores ApiException message and rethrows on API error', () async {
      final apiError = ApiException(
        message: 'Invalid email or password.',
        statusCode: 401,
      );
      when(
        () => mockRepo.login(
          email: 'aarav@example.com',
          password: 'wrong',
        ),
      ).thenThrow(apiError);

      final notifier = AuthNotifier(mockRepo);
      addTearDown(notifier.dispose);
      await _flushMicrotasks();

      await expectLater(
        notifier.login('aarav@example.com', 'wrong'),
        throwsA(same(apiError)),
      );

      expect(notifier.state.isLoading, isFalse);
      expect(notifier.state.user, isNull);
      expect(notifier.state.error, 'Invalid email or password.');
    });

    test('maps generic error via userErrorMessage and rethrows', () async {
      when(
        () => mockRepo.login(
          email: 'admin@example.com',
          password: 'Password1!',
        ),
      ).thenThrow(
        Exception('Admin accounts use the web admin panel, not this portal.'),
      );

      final notifier = AuthNotifier(mockRepo);
      addTearDown(notifier.dispose);
      await _flushMicrotasks();

      await expectLater(
        notifier.login('admin@example.com', 'Password1!'),
        throwsA(isA<Exception>()),
      );

      expect(notifier.state.isLoading, isFalse);
      expect(
        notifier.state.error,
        'Admin accounts use the web admin panel, not this portal.',
      );

      // Technical error falls back to friendly generic message.
      when(
        () => mockRepo.login(
          email: 'aarav@example.com',
          password: 'Password1!',
        ),
      ).thenThrow(Exception('SocketException: Connection refused'));

      await expectLater(
        notifier.login('aarav@example.com', 'Password1!'),
        throwsA(isA<Exception>()),
      );

      expect(
        notifier.state.error,
        'Something went wrong. Please try again.',
      );
    });
  });

  group('refreshUser', () {
    test('updates user and clears error on success', () async {
      final initialUser = _tenantUser(name: 'Initial');
      final updatedUser = _tenantUser(name: 'Updated', tenantId: 't-77');
      when(() => mockRepo.restoreSession())
          .thenAnswer((_) async => _session(initialUser));
      when(() => mockRepo.me()).thenAnswer((_) async => initialUser);

      final notifier = AuthNotifier(mockRepo);
      addTearDown(notifier.dispose);
      await _flushMicrotasks();

      when(() => mockRepo.me()).thenAnswer((_) async => updatedUser);
      await notifier.refreshUser();

      expect(notifier.state.user, updatedUser);
      expect(notifier.state.isLoading, isFalse);
      expect(notifier.state.error, isNull);
    });

    test('keeps existing state when /auth/me fails', () async {
      final initialUser = _tenantUser(name: 'Stable User');
      when(() => mockRepo.restoreSession())
          .thenAnswer((_) async => _session(initialUser));
      when(() => mockRepo.me()).thenAnswer((_) async => initialUser);

      final notifier = AuthNotifier(mockRepo);
      addTearDown(notifier.dispose);
      await _flushMicrotasks();

      when(() => mockRepo.me()).thenThrow(Exception('Network down'));
      await notifier.refreshUser();

      expect(notifier.state.user, initialUser);
      expect(notifier.state.isLoading, isFalse);
    });
  });

  group('ensureTenantId', () {
    test('returns cached tenantId without calling /auth/me', () async {
      final user = _tenantUser(tenantId: 't-cached');
      when(() => mockRepo.restoreSession())
          .thenAnswer((_) async => _session(user));
      when(() => mockRepo.me()).thenAnswer((_) async => user);

      final notifier = AuthNotifier(mockRepo);
      addTearDown(notifier.dispose);
      await _flushMicrotasks();
      clearInteractions(mockRepo);

      final tenantId = await notifier.ensureTenantId();

      expect(tenantId, 't-cached');
      verifyNever(() => mockRepo.me());
    });

    test('self-heals missing tenantId via refreshUser', () async {
      final staleUser = _tenantUser(tenantId: null);
      final healedUser = _tenantUser(tenantId: 't-healed');
      when(() => mockRepo.restoreSession())
          .thenAnswer((_) async => _session(staleUser));
      when(() => mockRepo.me()).thenAnswer((_) async => staleUser);

      final notifier = AuthNotifier(mockRepo);
      addTearDown(notifier.dispose);
      await _flushMicrotasks();
      clearInteractions(mockRepo);

      when(() => mockRepo.me()).thenAnswer((_) async => healedUser);
      final tenantId = await notifier.ensureTenantId();

      expect(tenantId, 't-healed');
      expect(notifier.state.user?.tenantId, 't-healed');
      verify(() => mockRepo.me()).called(1);
    });

    test('returns null when tenantId remains missing after refreshUser',
        () async {
      final noTenantUser = _tenantUser(tenantId: '');
      when(() => mockRepo.restoreSession())
          .thenAnswer((_) async => _session(noTenantUser));
      when(() => mockRepo.me()).thenAnswer((_) async => noTenantUser);

      final notifier = AuthNotifier(mockRepo);
      addTearDown(notifier.dispose);
      await _flushMicrotasks();
      clearInteractions(mockRepo);

      final tenantId = await notifier.ensureTenantId();

      expect(tenantId, isNull);
      verify(() => mockRepo.me()).called(1);
    });
  });

  group('logout', () {
    test('calls repository logout and resets auth state', () async {
      final user = _tenantUser();
      when(() => mockRepo.restoreSession())
          .thenAnswer((_) async => _session(user));
      when(() => mockRepo.me()).thenAnswer((_) async => user);

      final notifier = AuthNotifier(mockRepo);
      addTearDown(notifier.dispose);
      await _flushMicrotasks();
      expect(notifier.state.isAuthenticated, isTrue);

      await notifier.logout();

      verify(() => mockRepo.logout()).called(1);
      expect(notifier.state.user, isNull);
      expect(notifier.state.isLoading, isFalse);
      expect(notifier.state.isAuthenticated, isFalse);
    });
  });
}
