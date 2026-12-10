import 'dart:async';

import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http_mock_adapter/http_mock_adapter.dart';
import 'package:mocktail/mocktail.dart';
import 'package:tenet_pg_portal/core/models/user.dart';
import 'package:tenet_pg_portal/core/network/api_client.dart';
import 'package:tenet_pg_portal/core/network/api_exception.dart';
import 'package:tenet_pg_portal/core/storage/token_storage.dart';

class MockTokenStorage extends Mock implements TokenStorage {}

class MockFlutterSecureStorage extends Mock implements FlutterSecureStorage {}

void main() {
  late MockTokenStorage mockStorage;

  setUp(() {
    mockStorage = MockTokenStorage();
  });

  test('ApiClient attaches Bearer token from TokenStorage to outgoing requests', () async {
    when(() => mockStorage.readAccessToken()).thenAnswer((_) async => 'mock_token_123');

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

  test('ApiClient triggers token refresh on 401 and retries original request', () async {
    when(() => mockStorage.readAccessToken()).thenAnswer((_) async => 'expired_token');

    var refreshCalled = false;
    Future<String?> mockRefresh() async {
      refreshCalled = true;
      when(() => mockStorage.readAccessToken()).thenAnswer((_) async => 'new_fresh_token');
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
      (server) => server.reply(401, {'success': false, 'error': {'message': 'Unauthorized'}}),
    );

    // Retry with new token succeeds with 200
    dioAdapter.onGet(
      '/protected',
      (server) => server.reply(200, {'success': true, 'data': 'refreshed_data'}),
      headers: {'Authorization': 'Bearer new_fresh_token'},
    );

    final result = await client.getJson<String>(
      '/protected',
      parse: (data) => data as String,
    );

    expect(refreshCalled, true);
    expect(result, 'refreshed_data');
  });

  test('TokenStorage caches access and refresh tokens in memory across reads and writes', () async {
    final mockSecure = MockFlutterSecureStorage();
    when(() => mockSecure.read(key: 'tenet_access_token')).thenAnswer((_) async => 'disk_at');
    when(() => mockSecure.read(key: 'tenet_refresh_token')).thenAnswer((_) async => 'disk_rt');
    when(() => mockSecure.write(key: any(named: 'key'), value: any(named: 'value')))
        .thenAnswer((_) async {});
    when(() => mockSecure.delete(key: any(named: 'key'))).thenAnswer((_) async {});

    final storage = TokenStorage(secureStorage: mockSecure);

    // First read hits secure storage; subsequent reads come from memory cache
    expect(await storage.readAccessToken(), 'disk_at');
    expect(await storage.readAccessToken(), 'disk_at');
    expect(await storage.readRefreshToken(), 'disk_rt');
    expect(await storage.readRefreshToken(), 'disk_rt');

    verify(() => mockSecure.read(key: 'tenet_access_token')).called(1);
    verify(() => mockSecure.read(key: 'tenet_refresh_token')).called(1);

    // saveTokens updates in-memory cache without requiring a re-read
    await storage.saveTokens(const AuthTokens(accessToken: 'new_at', refreshToken: 'new_rt'));
    expect(await storage.readAccessToken(), 'new_at');
    expect(await storage.readRefreshToken(), 'new_rt');
    verifyNever(() => mockSecure.read(key: 'tenet_access_token'));
    verifyNever(() => mockSecure.read(key: 'tenet_refresh_token'));

    // saveSession updates in-memory cache
    await storage.saveSession(
      const AuthSession(
        user: AppUser(
          id: 'u1',
          name: 'Tenant',
          email: 't@example.com',
          phone: '+919876543210',
          role: AppRole.tenant,
          isActive: true,
        ),
        tokens: AuthTokens(accessToken: 'sess_at', refreshToken: 'sess_rt'),
      ),
    );
    expect(await storage.readAccessToken(), 'sess_at');
    expect(await storage.readRefreshToken(), 'sess_rt');

    // clear resets in-memory cache to null without hitting secure storage on subsequent reads
    await storage.clear();
    expect(await storage.readAccessToken(), isNull);
    expect(await storage.readRefreshToken(), isNull);
    verifyNever(() => mockSecure.read(key: 'tenet_access_token'));
    verifyNever(() => mockSecure.read(key: 'tenet_refresh_token'));
  });

  test('ApiClient serializes concurrent 401 responses into a single onRefresh call', () async {
    when(() => mockStorage.readAccessToken()).thenAnswer((_) async => 'expired_token');

    var refreshCount = 0;
    final refreshStarted = Completer<void>();
    final refreshGate = Completer<String?>();

    final client = ApiClient(
      storage: mockStorage,
      onRefresh: () {
        refreshCount += 1;
        if (!refreshStarted.isCompleted) {
          refreshStarted.complete();
        }
        return refreshGate.future;
      },
    );

    final dioAdapter = DioAdapter(dio: client.dio);

    for (final path in ['/a', '/b', '/c']) {
      dioAdapter.onGet(
        path,
        (server) => server.reply(401, {'success': false, 'error': {'message': 'Unauthorized'}}),
        headers: {'Authorization': 'Bearer expired_token'},
      );
      dioAdapter.onGet(
        path,
        (server) => server.reply(200, {'success': true, 'data': 'ok_$path'}),
        headers: {'Authorization': 'Bearer fresh_token'},
      );
    }

    final f1 = client.getJson<String>('/a', parse: (d) => d as String);
    final f2 = client.getJson<String>('/b', parse: (d) => d as String);
    final f3 = client.getJson<String>('/c', parse: (d) => d as String);

    await refreshStarted.future;
    await Future<void>.delayed(const Duration(milliseconds: 20));
    expect(refreshCount, 1);

    refreshGate.complete('fresh_token');

    final results = await Future.wait([f1, f2, f3]);
    expect(refreshCount, 1);
    expect(results, ['ok_/a', 'ok_/b', 'ok_/c']);
  });

  test('ApiClient skips refresh on /auth/ paths and prevents retry loops on repeated 401', () async {
    when(() => mockStorage.readAccessToken()).thenAnswer((_) async => 'expired_token');

    var refreshCount = 0;
    final client = ApiClient(
      storage: mockStorage,
      onRefresh: () async {
        refreshCount += 1;
        return 'still_bad_token';
      },
    );

    final dioAdapter = DioAdapter(dio: client.dio);

    // /auth/login should not trigger onRefresh
    dioAdapter.onPost(
      '/auth/login',
      (server) => server.reply(401, {'success': false, 'error': {'message': 'Invalid credentials'}}),
      data: {'email': 'a@b.com', 'password': 'wrong'},
    );

    await expectLater(
      client.postJson<dynamic>(
        '/auth/login',
        body: {'email': 'a@b.com', 'password': 'wrong'},
        parse: (d) => d,
      ),
      throwsA(isA<ApiException>()),
    );
    expect(refreshCount, 0);

    // A protected endpoint that returns 401 even after refresh only refreshes once
    dioAdapter.onGet(
      '/always-401',
      (server) => server.reply(401, {'success': false, 'error': {'message': 'Unauthorized'}}),
      headers: {'Authorization': 'Bearer expired_token'},
    );
    dioAdapter.onGet(
      '/always-401',
      (server) => server.reply(401, {'success': false, 'error': {'message': 'Still unauthorized'}}),
      headers: {'Authorization': 'Bearer still_bad_token'},
    );

    await expectLater(
      client.getJson<dynamic>('/always-401', parse: (d) => d),
      throwsA(isA<ApiException>()),
    );
    expect(refreshCount, 1);
  });
}
