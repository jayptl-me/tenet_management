import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http_mock_adapter/http_mock_adapter.dart';
import 'package:mocktail/mocktail.dart';
import 'package:tenet_pg_portal/core/models/user.dart';
import 'package:tenet_pg_portal/core/network/api_client.dart';
import 'package:tenet_pg_portal/core/network/api_exception.dart';
import 'package:tenet_pg_portal/core/storage/token_storage.dart';
import 'package:tenet_pg_portal/features/auth/providers/auth_provider.dart';

class MockTokenStorage extends Mock implements TokenStorage {}

void main() {
  late MockTokenStorage mockStorage;

  setUpAll(() {
    registerFallbackValue(
      const AuthTokens(accessToken: '', refreshToken: ''),
    );
  });

  setUp(() {
    mockStorage = MockTokenStorage();
  });

  test('ApiClient attaches Bearer token from TokenStorage to outgoing requests',
      () async {
    when(() => mockStorage.readAccessToken())
        .thenAnswer((_) async => 'mock_token_123');

    final client = ApiClient(storage: mockStorage);
    final dioAdapter = DioAdapter(dio: client.dio);

    dioAdapter.onGet(
      '/test',
      (server) => server.reply(200, {'success': true, 'data': 'ok'}),
      headers: {'Authorization': 'Bearer mock_token_123'},
    );

    final result = await client.getJson<String>(
      '/test',
      parse: (data) => data as String,
    );

    expect(result, 'ok');
  });

  test('ApiClient triggers token refresh on 401 and retries original request',
      () async {
    when(() => mockStorage.readAccessToken())
        .thenAnswer((_) async => 'expired_token');

    var refreshCalled = false;
    Future<String?> mockRefresh() async {
      refreshCalled = true;
      when(() => mockStorage.readAccessToken())
          .thenAnswer((_) async => 'new_fresh_token');
      return 'new_fresh_token';
    }

    final client = ApiClient(
      storage: mockStorage,
      onRefresh: mockRefresh,
    );

    final dioAdapter = DioAdapter(dio: client.dio);

    // Initial call fails with 401
    dioAdapter.onGet(
      '/protected',
      (server) => server.reply(401, {
        'success': false,
        'error': {'message': 'Unauthorized'}
      }),
    );

    // Retry with new token succeeds with 200
    dioAdapter.onGet(
      '/protected',
      (server) =>
          server.reply(200, {'success': true, 'data': 'refreshed_data'}),
      headers: {'Authorization': 'Bearer new_fresh_token'},
    );

    final result = await client.getJson<String>(
      '/protected',
      parse: (data) => data as String,
    );

    expect(refreshCalled, true);
    expect(result, 'refreshed_data');
  });

  test(
      'ApiClient server-unavailable fallback starts the second sentence with Please',
      () async {
    when(() => mockStorage.readAccessToken()).thenAnswer((_) async => 'token');

    final client = ApiClient(storage: mockStorage);
    final dioAdapter = DioAdapter(dio: client.dio);
    dioAdapter.onGet(
      '/down',
      (server) => server.reply(503, {'success': false, 'error': {}}),
    );

    await expectLater(
      client.getJson<String>('/down', parse: (data) => data as String),
      throwsA(
        isA<ApiException>().having(
          (error) => error.message,
          'message',
          'The server is temporarily unavailable. Please try again shortly.',
        ),
      ),
    );
  });

  test('ApiClient hides feature-disabled server wording from residents',
      () async {
    when(() => mockStorage.readAccessToken()).thenAnswer((_) async => 'token');

    final client = ApiClient(storage: mockStorage);
    final dioAdapter = DioAdapter(dio: client.dio);
    dioAdapter.onGet(
      '/meals',
      (server) => server.reply(403, {
        'success': false,
        'error': {
          'code': 'FEATURE_DISABLED',
          'message': 'Feature "messEnabled" is disabled in app configuration.',
        },
      }),
    );

    await expectLater(
      client.getJson<String>('/meals', parse: (data) => data as String),
      throwsA(
        isA<ApiException>()
            .having((error) => error.code, 'code', 'FEATURE_DISABLED')
            .having(
              (error) => error.message,
              'message',
              'You do not have permission to perform this action.',
            )
            .having(
              (error) => error.message.contains('messEnabled'),
              'contains server wording',
              false,
            ),
      ),
    );
  });

  test(
      'ApiClient deduplicates 7 concurrent 401 responses into a single onRefresh call',
      () async {
    var currentToken = 'expired_token';
    when(() => mockStorage.readAccessToken())
        .thenAnswer((_) async => currentToken);

    var refreshCount = 0;
    Future<String?> mockRefresh() async {
      refreshCount += 1;
      await Future<void>.delayed(const Duration(milliseconds: 25));
      currentToken = 'new_fresh_token';
      return currentToken;
    }

    final client = ApiClient(
      storage: mockStorage,
      onRefresh: mockRefresh,
    );
    final dioAdapter = DioAdapter(dio: client.dio);

    const paths = [
      '/tenant/summary',
      '/invoices',
      '/complaints',
      '/notifications',
      '/menus/today',
      '/laundry/slots',
      '/attendance',
    ];

    for (final path in paths) {
      dioAdapter.onGet(
        path,
        (server) => server.reply(401, {
          'success': false,
          'error': {'code': 'TOKEN_EXPIRED', 'message': 'Expired'}
        }),
        headers: {'Authorization': 'Bearer expired_token'},
      );
      dioAdapter.onGet(
        path,
        (server) => server.reply(200, {'success': true, 'data': 'ok:$path'}),
        headers: {'Authorization': 'Bearer new_fresh_token'},
      );
    }

    final results = await Future.wait(
      paths.map(
        (path) => client.getJson<String>(path, parse: (data) => data as String),
      ),
    );

    expect(refreshCount, 1);
    expect(results, paths.map((path) => 'ok:$path').toList());
  });

  test(
      'ApiClient retries a late 401 with already-updated TokenStorage token without calling onRefresh',
      () async {
    var readCount = 0;
    when(() => mockStorage.readAccessToken()).thenAnswer((_) async {
      readCount += 1;
      // First read happens in onRequest (old token); second read happens in
      // onError after another request already persisted the fresh token.
      return readCount == 1 ? 'expired_token' : 'new_fresh_token';
    });

    var refreshCount = 0;
    final client = ApiClient(
      storage: mockStorage,
      onRefresh: () async {
        refreshCount += 1;
        return 'should_not_be_used';
      },
    );
    final dioAdapter = DioAdapter(dio: client.dio);

    dioAdapter.onGet(
      '/late-request',
      (server) => server.reply(401, {
        'success': false,
        'error': {'message': 'Unauthorized'}
      }),
      headers: {'Authorization': 'Bearer expired_token'},
    );
    dioAdapter.onGet(
      '/late-request',
      (server) => server.reply(200, {'success': true, 'data': 'late_ok'}),
      headers: {'Authorization': 'Bearer new_fresh_token'},
    );

    final result = await client.getJson<String>(
      '/late-request',
      parse: (data) => data as String,
    );

    expect(refreshCount, 0);
    expect(result, 'late_ok');
  });

  test(
      'ApiClient fails immediately when a retried request returns 401 without refreshing again',
      () async {
    var currentToken = 'expired_token';
    when(() => mockStorage.readAccessToken())
        .thenAnswer((_) async => currentToken);

    var refreshCount = 0;
    final client = ApiClient(
      storage: mockStorage,
      onRefresh: () async {
        refreshCount += 1;
        currentToken = 'still_rejected_token';
        return currentToken;
      },
    );
    final dioAdapter = DioAdapter(dio: client.dio);

    dioAdapter.onGet(
      '/revoked',
      (server) => server.reply(401, {
        'success': false,
        'error': {'code': 'UNAUTHORIZED', 'message': 'Unauthorized'}
      }),
      headers: {'Authorization': 'Bearer expired_token'},
    );
    dioAdapter.onGet(
      '/revoked',
      (server) => server.reply(401, {
        'success': false,
        'error': {'code': 'UNAUTHORIZED', 'message': 'Unauthorized'}
      }),
      headers: {'Authorization': 'Bearer still_rejected_token'},
    );

    await expectLater(
      client.getJson<String>('/revoked', parse: (data) => data as String),
      throwsA(
        isA<ApiException>().having((e) => e.statusCode, 'statusCode', 401),
      ),
    );
    expect(refreshCount, 1);
  });

  test(
      'ApiClient skips token refresh for auth endpoints returning 401',
      () async {
    when(() => mockStorage.readAccessToken())
        .thenAnswer((_) async => 'existing_token');

    var refreshCount = 0;
    final client = ApiClient(
      storage: mockStorage,
      onRefresh: () async {
        refreshCount += 1;
        return 'unexpected_token';
      },
    );
    final dioAdapter = DioAdapter(dio: client.dio);

    const authEndpoints = [
      'auth/login',
      'auth/refresh',
      'auth/forgot-password',
      'auth/reset-password',
    ];

    for (final endpoint in authEndpoints) {
      dioAdapter.onPost(
        '/$endpoint',
        (server) => server.reply(401, {
          'success': false,
          'error': {'code': 'INVALID_CREDENTIALS', 'message': 'Invalid'}
        }),
        data: Matchers.any,
      );

      await expectLater(
        client.postJson<dynamic>(
          endpoint,
          body: {'test': true},
          parse: (data) => data,
        ),
        throwsA(
          isA<ApiException>().having((e) => e.statusCode, 'statusCode', 401),
        ),
      );
    }

    expect(refreshCount, 0);
  });

  test(
      'ApiClient propagates original 401 to all waiters when onRefresh returns null and resets lock',
      () async {
    var currentToken = 'expired_token';
    when(() => mockStorage.readAccessToken())
        .thenAnswer((_) async => currentToken);

    var refreshCount = 0;
    var shouldSucceed = false;
    final client = ApiClient(
      storage: mockStorage,
      onRefresh: () async {
        refreshCount += 1;
        await Future<void>.delayed(const Duration(milliseconds: 15));
        if (!shouldSucceed) return null;
        currentToken = 'recovered_token';
        return currentToken;
      },
    );
    final dioAdapter = DioAdapter(dio: client.dio);

    for (final path in ['/a', '/b', '/c']) {
      dioAdapter.onGet(
        path,
        (server) => server.reply(401, {
          'success': false,
          'error': {'code': 'TOKEN_EXPIRED', 'message': 'Expired'}
        }),
        headers: {'Authorization': 'Bearer expired_token'},
      );
      dioAdapter.onGet(
        path,
        (server) => server.reply(200, {'success': true, 'data': 'recovered'}),
        headers: {'Authorization': 'Bearer recovered_token'},
      );
    }

    final errors = await Future.wait(
      ['/a', '/b', '/c'].map((path) async {
        try {
          await client.getJson<String>(path, parse: (data) => data as String);
          return null;
        } on ApiException catch (e) {
          return e;
        }
      }),
    );

    expect(refreshCount, 1);
    for (final err in errors) {
      expect(err, isNotNull);
      expect(err!.statusCode, 401);
      expect(err.code, 'TOKEN_EXPIRED');
    }

    // Subsequent 401 after lock reset must trigger a fresh refresh cycle.
    shouldSucceed = true;
    final recovered = await client.getJson<String>(
      '/a',
      parse: (data) => data as String,
    );
    expect(refreshCount, 2);
    expect(recovered, 'recovered');
  });

  test(
      'ApiClient propagates original 401 to all waiters when onRefresh throws and resets lock',
      () async {
    var currentToken = 'expired_token';
    when(() => mockStorage.readAccessToken())
        .thenAnswer((_) async => currentToken);

    var refreshCount = 0;
    var shouldThrow = true;
    final client = ApiClient(
      storage: mockStorage,
      onRefresh: () async {
        refreshCount += 1;
        await Future<void>.delayed(const Duration(milliseconds: 15));
        if (shouldThrow) {
          throw StateError('network down');
        }
        currentToken = 'recovered_after_throw';
        return currentToken;
      },
    );
    final dioAdapter = DioAdapter(dio: client.dio);

    for (final path in ['/x', '/y', '/z']) {
      dioAdapter.onGet(
        path,
        (server) => server.reply(401, {
          'success': false,
          'error': {'code': 'TOKEN_EXPIRED', 'message': 'Expired'}
        }),
        headers: {'Authorization': 'Bearer expired_token'},
      );
      dioAdapter.onGet(
        path,
        (server) => server.reply(200, {'success': true, 'data': 'ok'}),
        headers: {'Authorization': 'Bearer recovered_after_throw'},
      );
    }

    final errors = await Future.wait(
      ['/x', '/y', '/z'].map((path) async {
        try {
          await client.getJson<String>(path, parse: (data) => data as String);
          return null;
        } on ApiException catch (e) {
          return e;
        }
      }),
    );

    expect(refreshCount, 1);
    for (final err in errors) {
      expect(err, isNotNull);
      expect(err!.statusCode, 401);
      expect(err.code, 'TOKEN_EXPIRED');
    }

    // Subsequent 401 after lock reset must trigger a fresh refresh cycle.
    shouldThrow = false;
    final recovered = await client.getJson<String>(
      '/x',
      parse: (data) => data as String,
    );
    expect(refreshCount, 2);
    expect(recovered, 'ok');
  });

  test(
      'DioRefreshHelper reuses a single lightweight Dio without auth interceptors',
      () async {
    when(() => mockStorage.saveTokens(any())).thenAnswer((_) async {});

    final helper = DioRefreshHelper(mockStorage);
    final dioInstance = helper.dio;
    // Only Dio's built-in ImplyContentTypeInterceptor should be present (no auth InterceptorsWrapper).
    expect(dioInstance.interceptors.whereType<InterceptorsWrapper>(), isEmpty);

    final dioAdapter = DioAdapter(dio: dioInstance);
    dioAdapter.onPost(
      '/auth/refresh',
      (server) => server.reply(200, {
        'success': true,
        'data': {
          'accessToken': 'fresh_access_1',
          'refreshToken': 'fresh_refresh_1',
        },
      }),
      data: {'refreshToken': 'old_refresh'},
    );
    dioAdapter.onPost(
      '/auth/refresh',
      (server) => server.reply(200, {
        'success': true,
        'data': {
          'accessToken': 'fresh_access_2',
          'refreshToken': 'fresh_refresh_2',
        },
      }),
      data: {'refreshToken': 'fresh_refresh_1'},
    );

    final first = await helper.refresh('old_refresh');
    final second = await helper.refresh('fresh_refresh_1');

    expect(first, 'fresh_access_1');
    expect(second, 'fresh_access_2');
    expect(identical(helper.dio, dioInstance), isTrue);
    verify(() => mockStorage.saveTokens(any())).called(2);
    verifyNever(() => mockStorage.readAccessToken());
  });
}
