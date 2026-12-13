import 'package:flutter_test/flutter_test.dart';
import 'package:http_mock_adapter/http_mock_adapter.dart';
import 'package:mocktail/mocktail.dart';
import 'package:tenet_pg_portal/core/network/api_client.dart';
import 'package:tenet_pg_portal/core/network/api_exception.dart';
import 'package:tenet_pg_portal/core/storage/token_storage.dart';

class MockTokenStorage extends Mock implements TokenStorage {}

void main() {
  late MockTokenStorage mockStorage;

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

  test('ApiClient stops after one 401 refresh retry when retry still returns 401',
      () async {
    when(() => mockStorage.readAccessToken())
        .thenAnswer((_) async => 'expired_token');

    var refreshCalls = 0;
    Future<String?> mockRefresh() async {
      refreshCalls++;
      if (refreshCalls > 1) return null;
      when(() => mockStorage.readAccessToken())
          .thenAnswer((_) async => 'still_invalid_token');
      return 'still_invalid_token';
    }

    final client = ApiClient(
      storage: mockStorage,
      onRefresh: mockRefresh,
    );

    final dioAdapter = DioAdapter(dio: client.dio);
    dioAdapter.onGet(
      '/protected',
      (server) => server.reply(401, {
        'success': false,
        'error': {'code': 'UNAUTHORIZED', 'message': 'Token invalid'},
      }),
    );
    dioAdapter.onGet(
      '/protected',
      (server) => server.reply(401, {
        'success': false,
        'error': {'code': 'UNAUTHORIZED', 'message': 'Token still invalid'},
      }),
      headers: {'Authorization': 'Bearer still_invalid_token'},
    );

    await expectLater(
      client.getJson<String>('/protected', parse: (data) => data as String),
      throwsA(
        isA<ApiException>()
            .having((error) => error.statusCode, 'statusCode', 401)
            .having(
              (error) => error.message,
              'message',
              'Your session has expired. Please sign in again.',
            ),
      ),
    );

    expect(refreshCalls, 1);
  });

  test('ApiClient handles onRefresh returning null, empty, or throwing without looping',
      () async {
    for (final mode in ['null', 'empty', 'throw']) {
      when(() => mockStorage.readAccessToken())
          .thenAnswer((_) async => 'expired_token');

      var refreshCalls = 0;
      Future<String?> mockRefresh() async {
        refreshCalls++;
        if (mode == 'null') return null;
        if (mode == 'empty') return '';
        throw Exception('refresh endpoint unreachable');
      }

      final client = ApiClient(
        storage: mockStorage,
        onRefresh: mockRefresh,
      );
      final dioAdapter = DioAdapter(dio: client.dio);
      dioAdapter.onGet(
        '/protected-$mode',
        (server) => server.reply(401, {
          'success': false,
          'error': {'code': 'UNAUTHORIZED', 'message': 'Unauthorized'},
        }),
      );

      await expectLater(
        client.getJson<String>(
          '/protected-$mode',
          parse: (data) => data as String,
        ),
        throwsA(
          isA<ApiException>()
              .having((error) => error.statusCode, 'statusCode', 401)
              .having(
                (error) => error.message,
                'message',
                'Your session has expired. Please sign in again.',
              ),
        ),
      );
      expect(refreshCalls, 1, reason: 'mode=$mode should call onRefresh once');
    }
  });

  test('ApiClient _unwrap sanitizes non-allowlisted 2xx success: false errors',
      () async {
    when(() => mockStorage.readAccessToken()).thenAnswer((_) async => 'token');

    final client = ApiClient(storage: mockStorage);
    final dioAdapter = DioAdapter(dio: client.dio);
    dioAdapter.onGet(
      '/soft-error',
      (server) => server.reply(200, {
        'success': false,
        'error': {
          'code': 'INTERNAL_ERROR',
          'message': 'MongooseError: Cast to ObjectId failed for value "abc"',
        },
      }),
    );

    await expectLater(
      client.getJson<String>('/soft-error', parse: (data) => data as String),
      throwsA(
        isA<ApiException>()
            .having((error) => error.code, 'code', 'INTERNAL_ERROR')
            .having(
              (error) => error.message,
              'message',
              'The request could not be completed. Please try again.',
            )
            .having(
              (error) => error.message.contains('MongooseError'),
              'contains backend internals',
              false,
            ),
      ),
    );
  });

  test('ApiClient _unwrap preserves allowlisted 2xx success: false messages',
      () async {
    when(() => mockStorage.readAccessToken()).thenAnswer((_) async => 'token');

    final client = ApiClient(storage: mockStorage);
    final dioAdapter = DioAdapter(dio: client.dio);
    dioAdapter.onGet(
      '/validation-error',
      (server) => server.reply(200, {
        'success': false,
        'error': {
          'code': 'VALIDATION_ERROR',
          'message': 'Phone number must be 10 digits.',
        },
      }),
    );

    await expectLater(
      client.getJson<String>(
        '/validation-error',
        parse: (data) => data as String,
      ),
      throwsA(
        isA<ApiException>()
            .having((error) => error.code, 'code', 'VALIDATION_ERROR')
            .having(
              (error) => error.message,
              'message',
              'Phone number must be 10 digits.',
            ),
      ),
    );
  });

  test('ApiClient _unwrap returns safe fallback when 2xx success: false omits error map',
      () async {
    when(() => mockStorage.readAccessToken()).thenAnswer((_) async => 'token');

    final client = ApiClient(storage: mockStorage);
    final dioAdapter = DioAdapter(dio: client.dio);
    dioAdapter.onGet(
      '/empty-error',
      (server) => server.reply(200, {'success': false}),
    );

    await expectLater(
      client.getJson<String>('/empty-error', parse: (data) => data as String),
      throwsA(
        isA<ApiException>().having(
          (error) => error.message,
          'message',
          'The request could not be completed. Please try again.',
        ),
      ),
    );
  });
}
