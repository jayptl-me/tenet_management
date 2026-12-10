import 'package:flutter_test/flutter_test.dart';
import 'package:mocktail/mocktail.dart';
import 'package:tenet_pg_portal/core/models/user.dart';
import 'package:tenet_pg_portal/core/network/api_exception.dart';
import 'package:tenet_pg_portal/core/storage/token_storage.dart';
import 'package:tenet_pg_portal/features/auth/data/auth_repository.dart';
import 'package:tenet_pg_portal/features/auth/providers/auth_provider.dart';

class MockAuthRepository extends Mock implements AuthRepository {}

void main() {
  late MockAuthRepository mockRepo;

  const tenantUser = AppUser(
    id: 'user-1',
    name: 'Aarav Sharma',
    email: 'aarav@pg.com',
    phone: '+919876543210',
    role: AppRole.tenant,
    isActive: true,
    tenantId: 'tenant-1',
  );

  const legacyTenantUser = AppUser(
    id: 'user-1',
    name: 'Aarav Sharma',
    email: 'aarav@pg.com',
    phone: '+919876543210',
    role: AppRole.tenant,
    isActive: true,
    tenantId: null,
  );

  const tokens = AuthTokens(
    accessToken: 'access-tok',
    refreshToken: 'refresh-tok',
  );

  const session = AuthSession(user: tenantUser, tokens: tokens);

  setUp(() {
    mockRepo = MockAuthRepository();
  });

  group('AuthNotifier', () {
    test('restore() clears loading and leaves user null when no stored session', () async {
      when(() => mockRepo.restoreSession()).thenAnswer((_) async => null);

      final notifier = AuthNotifier(mockRepo);
      await Future<void>.delayed(Duration.zero);

      expect(notifier.state.isLoading, isFalse);
      expect(notifier.state.isAuthenticated, isFalse);
      expect(notifier.state.user, isNull);
      verifyNever(() => mockRepo.me());
    });

    test('restore() hydrates user via /auth/me when stored session exists', () async {
      when(() => mockRepo.restoreSession()).thenAnswer((_) async => session);
      when(() => mockRepo.me()).thenAnswer((_) async => tenantUser);

      final notifier = AuthNotifier(mockRepo);
      await Future<void>.delayed(Duration.zero);

      expect(notifier.state.isLoading, isFalse);
      expect(notifier.state.isAuthenticated, isTrue);
      expect(notifier.state.user?.id, equals('user-1'));
      verify(() => mockRepo.me()).called(1);
    });

    test('restore() logs out and resets state when /auth/me fails', () async {
      when(() => mockRepo.restoreSession()).thenAnswer((_) async => session);
      when(() => mockRepo.me()).thenThrow(
        ApiException(message: 'Token expired', statusCode: 401),
      );
      when(() => mockRepo.logout()).thenAnswer((_) async {});

      final notifier = AuthNotifier(mockRepo);
      await Future<void>.delayed(Duration.zero);

      expect(notifier.state.isLoading, isFalse);
      expect(notifier.state.isAuthenticated, isFalse);
      expect(notifier.state.user, isNull);
      verify(() => mockRepo.logout()).called(1);
    });

    test('login() authenticates user and clears error on success', () async {
      when(() => mockRepo.restoreSession()).thenAnswer((_) async => null);
      when(() => mockRepo.login(email: 'aarav@pg.com', password: 'Password1!'))
          .thenAnswer((_) async => session);

      final notifier = AuthNotifier(mockRepo);
      await Future<void>.delayed(Duration.zero);

      await notifier.login('aarav@pg.com', 'Password1!');

      expect(notifier.state.isLoading, isFalse);
      expect(notifier.state.isAuthenticated, isTrue);
      expect(notifier.state.user?.email, equals('aarav@pg.com'));
      expect(notifier.state.error, isNull);
    });

    test('login() stores ApiException message and rethrows on failure', () async {
      when(() => mockRepo.restoreSession()).thenAnswer((_) async => null);
      when(() => mockRepo.login(email: 'bad@pg.com', password: 'wrong'))
          .thenThrow(ApiException(message: 'Invalid credentials', statusCode: 401));

      final notifier = AuthNotifier(mockRepo);
      await Future<void>.delayed(Duration.zero);

      await expectLater(
        notifier.login('bad@pg.com', 'wrong'),
        throwsA(isA<ApiException>()),
      );

      expect(notifier.state.isLoading, isFalse);
      expect(notifier.state.isAuthenticated, isFalse);
      expect(notifier.state.error, equals('Invalid credentials'));
    });

    test('refreshUser() updates user on success and keeps existing user on error', () async {
      when(() => mockRepo.restoreSession()).thenAnswer((_) async => session);
      when(() => mockRepo.me()).thenAnswer((_) async => legacyTenantUser);

      final notifier = AuthNotifier(mockRepo);
      await Future<void>.delayed(Duration.zero);
      expect(notifier.state.user?.tenantId, isNull);

      // Heal via refreshUser()
      when(() => mockRepo.me()).thenAnswer((_) async => tenantUser);
      await notifier.refreshUser();
      expect(notifier.state.user?.tenantId, equals('tenant-1'));

      // Failure preserves existing user
      when(() => mockRepo.me()).thenThrow(Exception('network down'));
      await notifier.refreshUser();
      expect(notifier.state.user?.tenantId, equals('tenant-1'));
    });

    test('ensureTenantId() heals missing tenantId via /auth/me', () async {
      when(() => mockRepo.restoreSession()).thenAnswer((_) async => session);
      when(() => mockRepo.me()).thenAnswer((_) async => legacyTenantUser);

      final notifier = AuthNotifier(mockRepo);
      await Future<void>.delayed(Duration.zero);

      when(() => mockRepo.me()).thenAnswer((_) async => tenantUser);
      final tenantId = await notifier.ensureTenantId();

      expect(tenantId, equals('tenant-1'));
      expect(notifier.state.user?.tenantId, equals('tenant-1'));
    });

    test('logout() calls repository logout and clears user state', () async {
      when(() => mockRepo.restoreSession()).thenAnswer((_) async => session);
      when(() => mockRepo.me()).thenAnswer((_) async => tenantUser);
      when(() => mockRepo.logout()).thenAnswer((_) async {});

      final notifier = AuthNotifier(mockRepo);
      await Future<void>.delayed(Duration.zero);
      expect(notifier.state.isAuthenticated, isTrue);

      await notifier.logout();

      expect(notifier.state.isAuthenticated, isFalse);
      expect(notifier.state.user, isNull);
      expect(notifier.state.isLoading, isFalse);
      verify(() => mockRepo.logout()).called(1);
    });
  });
}
