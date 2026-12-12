import 'package:flutter_test/flutter_test.dart';
import 'package:http_mock_adapter/http_mock_adapter.dart';
import 'package:mocktail/mocktail.dart';
import 'package:tenet_pg_portal/core/models/user.dart';
import 'package:tenet_pg_portal/core/network/api_client.dart';
import 'package:tenet_pg_portal/core/storage/token_storage.dart';
import 'package:tenet_pg_portal/features/auth/data/auth_repository.dart';

class _MockTokenStorage extends Mock implements TokenStorage {}

Map<String, dynamic> _userJson({
  String id = 'u-1',
  String name = 'Aarav',
  String email = 'aarav@example.com',
  String phone = '9999999999',
  String role = 'tenant',
  String? tenantId = 't-1',
  String? guardianId,
}) =>
    {
      'id': id,
      'name': name,
      'email': email,
      'phone': phone,
      'role': role,
      'isActive': true,
      if (tenantId != null) 'tenantId': tenantId,
      if (guardianId != null) 'guardianId': guardianId,
    };

void main() {
  late _MockTokenStorage mockStorage;
  late ApiClient apiClient;
  late DioAdapter dioAdapter;
  late AuthRepository repo;

  setUpAll(() {
    registerFallbackValue(
      const AuthTokens(accessToken: 'a', refreshToken: 'r'),
    );
    registerFallbackValue(
      AuthSession(
        user: AppUser.fromJson(_userJson()),
        tokens: const AuthTokens(accessToken: 'a', refreshToken: 'r'),
      ),
    );
  });

  setUp(() {
    mockStorage = _MockTokenStorage();
    when(() => mockStorage.readAccessToken()).thenAnswer((_) async => null);
    when(() => mockStorage.readRefreshToken()).thenAnswer((_) async => null);
    when(() => mockStorage.readUser()).thenAnswer((_) async => null);
    when(() => mockStorage.saveSession(any())).thenAnswer((_) async {});
    when(() => mockStorage.saveTokens(any())).thenAnswer((_) async {});
    when(() => mockStorage.clear()).thenAnswer((_) async {});

    apiClient = ApiClient(storage: mockStorage);
    dioAdapter = DioAdapter(dio: apiClient.dio);
    repo = AuthRepository(api: apiClient, storage: mockStorage);
  });

  group('login', () {
    test('normalizes email, persists session, and returns tenant session',
        () async {
      dioAdapter.onPost(
        '/auth/login',
        (server) => server.reply(200, {
          'success': true,
          'data': {
            'user': _userJson(email: 'resident@example.com', role: 'tenant'),
            'accessToken': 'access-123',
            'refreshToken': 'refresh-456',
          },
        }),
        data: {
          'email': 'resident@example.com',
          'password': 'Password123!',
        },
      );

      final session = await repo.login(
        email: '  Resident@Example.COM  ',
        password: 'Password123!',
      );

      expect(session.user.role, AppRole.tenant);
      expect(session.user.email, 'resident@example.com');
      expect(session.tokens.accessToken, 'access-123');
      expect(session.tokens.refreshToken, 'refresh-456');
      verify(() => mockStorage.saveSession(session)).called(1);
    });

    test('allows guardian role and persists session', () async {
      dioAdapter.onPost(
        '/auth/login',
        (server) => server.reply(200, {
          'success': true,
          'data': {
            'user': _userJson(
              id: 'u-2',
              email: 'guardian@example.com',
              role: 'guardian',
              tenantId: null,
              guardianId: 'g-1',
            ),
            'accessToken': 'guardian-access',
            'refreshToken': 'guardian-refresh',
          },
        }),
        data: {
          'email': 'guardian@example.com',
          'password': 'Password123!',
        },
      );

      final session = await repo.login(
        email: 'guardian@example.com',
        password: 'Password123!',
      );

      expect(session.user.role, AppRole.guardian);
      expect(session.user.guardianId, 'g-1');
      verify(() => mockStorage.saveSession(session)).called(1);
    });

    test('rejects admin role before saving tokens', () async {
      dioAdapter.onPost(
        '/auth/login',
        (server) => server.reply(200, {
          'success': true,
          'data': {
            'user': _userJson(email: 'admin@example.com', role: 'admin'),
            'accessToken': 'admin-access',
            'refreshToken': 'admin-refresh',
          },
        }),
        data: {
          'email': 'admin@example.com',
          'password': 'Password123!',
        },
      );

      await expectLater(
        repo.login(email: 'admin@example.com', password: 'Password123!'),
        throwsA(
          isA<Exception>().having(
            (e) => e.toString(),
            'message',
            contains('Admin accounts use the web admin panel'),
          ),
        ),
      );
      verifyNever(() => mockStorage.saveSession(any()));
    });

    test('rejects unknown role before saving tokens', () async {
      dioAdapter.onPost(
        '/auth/login',
        (server) => server.reply(200, {
          'success': true,
          'data': {
            'user': _userJson(email: 'other@example.com', role: 'staff'),
            'accessToken': 'other-access',
            'refreshToken': 'other-refresh',
          },
        }),
        data: {
          'email': 'other@example.com',
          'password': 'Password123!',
        },
      );

      await expectLater(
        repo.login(email: 'other@example.com', password: 'Password123!'),
        throwsA(
          isA<Exception>().having(
            (e) => e.toString(),
            'message',
            contains('Unsupported account role'),
          ),
        ),
      );
      verifyNever(() => mockStorage.saveSession(any()));
    });
  });

  group('me', () {
    test('fetches current user and persists session when tokens exist',
        () async {
      when(() => mockStorage.readAccessToken())
          .thenAnswer((_) async => 'access-1');
      when(() => mockStorage.readRefreshToken())
          .thenAnswer((_) async => 'refresh-1');

      dioAdapter.onGet(
        '/auth/me',
        (server) => server.reply(200, {
          'success': true,
          'data': _userJson(name: 'Updated Resident', tenantId: 't-99'),
        }),
      );

      final user = await repo.me();

      expect(user.name, 'Updated Resident');
      expect(user.tenantId, 't-99');
      verify(
        () => mockStorage.saveSession(
          AuthSession(
            user: user,
            tokens: const AuthTokens(
              accessToken: 'access-1',
              refreshToken: 'refresh-1',
            ),
          ),
        ),
      ).called(1);
    });

    test('skips saving session when refresh token is missing', () async {
      when(() => mockStorage.readAccessToken())
          .thenAnswer((_) async => 'access-1');
      when(() => mockStorage.readRefreshToken()).thenAnswer((_) async => null);

      dioAdapter.onGet(
        '/auth/me',
        (server) => server.reply(200, {
          'success': true,
          'data': _userJson(),
        }),
      );

      final user = await repo.me();

      expect(user.id, 'u-1');
      verifyNever(() => mockStorage.saveSession(any()));
    });
  });

  group('refreshAccessToken', () {
    test('returns null without calling API when refresh token is missing',
        () async {
      when(() => mockStorage.readRefreshToken()).thenAnswer((_) async => null);
      expect(await repo.refreshAccessToken(), isNull);

      when(() => mockStorage.readRefreshToken()).thenAnswer((_) async => '');
      expect(await repo.refreshAccessToken(), isNull);

      verifyNever(() => mockStorage.saveTokens(any()));
    });

    test('refreshes tokens and saves rotated refresh token', () async {
      when(() => mockStorage.readRefreshToken())
          .thenAnswer((_) async => 'old-refresh');

      dioAdapter.onPost(
        '/auth/refresh',
        (server) => server.reply(200, {
          'success': true,
          'data': {
            'accessToken': 'new-access',
            'refreshToken': 'new-refresh',
          },
        }),
        data: {'refreshToken': 'old-refresh'},
      );

      final token = await repo.refreshAccessToken();

      expect(token, 'new-access');
      verify(
        () => mockStorage.saveTokens(
          const AuthTokens(
            accessToken: 'new-access',
            refreshToken: 'new-refresh',
          ),
        ),
      ).called(1);
    });

    test('retains previous refresh token when response omits refreshToken',
        () async {
      when(() => mockStorage.readRefreshToken())
          .thenAnswer((_) async => 'keep-refresh');

      dioAdapter.onPost(
        '/auth/refresh',
        (server) => server.reply(200, {
          'success': true,
          'data': {
            'accessToken': 'new-access-only',
          },
        }),
        data: {'refreshToken': 'keep-refresh'},
      );

      final token = await repo.refreshAccessToken();

      expect(token, 'new-access-only');
      verify(
        () => mockStorage.saveTokens(
          const AuthTokens(
            accessToken: 'new-access-only',
            refreshToken: 'keep-refresh',
          ),
        ),
      ).called(1);
    });
  });

  group('logout', () {
    test('calls /auth/logout and clears storage', () async {
      dioAdapter.onPost(
        '/auth/logout',
        (server) => server.reply(200, {'success': true, 'data': null}),
        data: <String, dynamic>{},
      );

      await repo.logout();

      verify(() => mockStorage.clear()).called(1);
    });

    test('still clears storage when /auth/logout fails', () async {
      dioAdapter.onPost(
        '/auth/logout',
        (server) => server.reply(500, {
          'success': false,
          'error': {'message': 'Server error'},
        }),
        data: <String, dynamic>{},
      );

      await repo.logout();

      verify(() => mockStorage.clear()).called(1);
    });
  });

  group('restoreSession', () {
    test('returns saved session when access token and user exist', () async {
      final cachedUser = AppUser.fromJson(_userJson());
      when(() => mockStorage.readAccessToken())
          .thenAnswer((_) async => 'saved-access');
      when(() => mockStorage.readRefreshToken())
          .thenAnswer((_) async => 'saved-refresh');
      when(() => mockStorage.readUser()).thenAnswer((_) async => cachedUser);

      final session = await repo.restoreSession();

      expect(session, isNotNull);
      expect(session!.user, cachedUser);
      expect(session.tokens.accessToken, 'saved-access');
      expect(session.tokens.refreshToken, 'saved-refresh');
    });

    test('defaults null refresh token to empty string when restoring session',
        () async {
      final cachedUser = AppUser.fromJson(_userJson());
      when(() => mockStorage.readAccessToken())
          .thenAnswer((_) async => 'saved-access');
      when(() => mockStorage.readRefreshToken()).thenAnswer((_) async => null);
      when(() => mockStorage.readUser()).thenAnswer((_) async => cachedUser);

      final session = await repo.restoreSession();

      expect(session, isNotNull);
      expect(session!.tokens.refreshToken, '');
    });

    test('returns null when access token or user is missing', () async {
      final cachedUser = AppUser.fromJson(_userJson());

      when(() => mockStorage.readAccessToken()).thenAnswer((_) async => null);
      when(() => mockStorage.readUser()).thenAnswer((_) async => cachedUser);
      expect(await repo.restoreSession(), isNull);

      when(() => mockStorage.readAccessToken()).thenAnswer((_) async => '');
      when(() => mockStorage.readUser()).thenAnswer((_) async => cachedUser);
      expect(await repo.restoreSession(), isNull);

      when(() => mockStorage.readAccessToken())
          .thenAnswer((_) async => 'saved-access');
      when(() => mockStorage.readUser()).thenAnswer((_) async => null);
      expect(await repo.restoreSession(), isNull);
    });
  });

  group('changePassword', () {
    test('sends PUT /auth/password with current and new passwords', () async {
      dioAdapter.onPut(
        '/auth/password',
        (server) => server.reply(200, {'success': true, 'data': null}),
        data: {
          'currentPassword': 'OldPassword1!',
          'newPassword': 'NewPassword2!',
        },
      );

      await repo.changePassword(
        currentPassword: 'OldPassword1!',
        newPassword: 'NewPassword2!',
      );
    });
  });

  group('forgotPassword', () {
    test('normalizes email and returns server message', () async {
      dioAdapter.onPost(
        '/auth/forgot-password',
        (server) => server.reply(200, {
          'success': true,
          'data': {'message': 'Reset instructions sent.'},
        }),
        data: {'email': 'resident@example.com'},
      );

      final message = await repo.forgotPassword(
        email: '  RESIDENT@Example.com ',
      );

      expect(message, 'Reset instructions sent.');
    });

    test('returns fallback message when server omits message', () async {
      dioAdapter.onPost(
        '/auth/forgot-password',
        (server) => server.reply(200, {
          'success': true,
          'data': <String, dynamic>{},
        }),
        data: {'email': 'resident@example.com'},
      );

      final message = await repo.forgotPassword(email: 'resident@example.com');

      expect(
        message,
        'If an account exists with this email, a password reset link has been sent.',
      );
    });
  });
}
