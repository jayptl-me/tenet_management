import 'package:flutter_test/flutter_test.dart';
import 'package:http_mock_adapter/http_mock_adapter.dart';
import 'package:mocktail/mocktail.dart';
import 'package:tenet_pg_portal/core/network/api_client.dart';
import 'package:tenet_pg_portal/core/network/api_exception.dart';
import 'package:tenet_pg_portal/core/network/paginated_response.dart';
import 'package:tenet_pg_portal/core/storage/token_storage.dart';
import 'package:tenet_pg_portal/features/guardian/data/guardian_repository.dart';
import 'package:tenet_pg_portal/features/tenant/data/tenant_repository.dart';

class MockTokenStorage extends Mock implements TokenStorage {}

void main() {
  group('PaginationMeta', () {
    test('parses standard meta fields and preserves extra keys', () {
      final meta = PaginationMeta.fromJson({
        'total': 48,
        'page': 1,
        'limit': 20,
        'totalPages': 3,
        'sharingLevel': 'summary',
        'message': 'Limited view',
      });

      expect(meta.total, 48);
      expect(meta.page, 1);
      expect(meta.limit, 20);
      expect(meta.totalPages, 3);
      expect(meta.hasMore, isTrue);
      expect(meta.extra['sharingLevel'], 'summary');
      expect(meta.extra['message'], 'Limited view');
      expect(meta.extra.containsKey('total'), isFalse);
    });

    test('computes totalPages when omitted or zero', () {
      final meta = PaginationMeta.fromJson({
        'total': 45,
        'page': 2,
        'limit': 20,
      });

      expect(meta.totalPages, 3);
      expect(meta.hasMore, isTrue);

      final lastPage = PaginationMeta.fromJson({
        'total': 45,
        'page': 3,
        'limit': 20,
      });
      expect(lastPage.totalPages, 3);
      expect(lastPage.hasMore, isFalse);
    });

    test('singlePage and empty factories report hasMore == false', () {
      final single = PaginationMeta.singlePage(5);
      expect(single.total, 5);
      expect(single.page, 1);
      expect(single.totalPages, 1);
      expect(single.hasMore, isFalse);

      const empty = PaginationMeta.empty();
      expect(empty.total, 0);
      expect(empty.page, 1);
      expect(empty.totalPages, 0);
      expect(empty.hasMore, isFalse);
    });
  });

  group('ApiClient.getPaginatedJson', () {
    late MockTokenStorage mockStorage;
    late ApiClient apiClient;
    late DioAdapter dioAdapter;

    setUp(() {
      mockStorage = MockTokenStorage();
      when(() => mockStorage.readAccessToken())
          .thenAnswer((_) async => 'valid_token');
      apiClient = ApiClient(storage: mockStorage);
      dioAdapter = DioAdapter(dio: apiClient.dio);
    });

    test('parses paginated envelope with data and meta', () async {
      dioAdapter.onGet(
        '/notices',
        (server) => server.reply(200, {
          'success': true,
          'data': [
            {'_id': 'n-1', 'title': 'Water shutdown'},
            {'_id': 'n-2', 'title': 'Rent due'},
          ],
          'meta': {
            'total': 48,
            'page': 2,
            'limit': 20,
            'totalPages': 3,
          },
        }),
        queryParameters: {'page': 2, 'limit': 20},
      );

      final result = await apiClient.getPaginatedJson<Map<String, dynamic>>(
        '/notices',
        query: {'page': 2, 'limit': 20},
        parseItem: (item) => Map<String, dynamic>.from(item as Map),
      );

      expect(result.items, hasLength(2));
      expect(result.items.first['title'], 'Water shutdown');
      expect(result.meta.total, 48);
      expect(result.meta.page, 2);
      expect(result.meta.limit, 20);
      expect(result.meta.totalPages, 3);
      expect(result.hasMore, isTrue);
    });

    test('falls back to singlePage meta when server omits meta', () async {
      dioAdapter.onGet(
        '/washing-machines',
        (server) => server.reply(200, {
          'success': true,
          'data': [
            {'_id': 'm-1', 'machineNumber': '1'},
          ],
        }),
        queryParameters: {'page': 1, 'limit': 20},
      );

      final result = await apiClient.getPaginatedJson<Map<String, dynamic>>(
        '/washing-machines',
        query: {'page': 1, 'limit': 20},
        parseItem: (item) => Map<String, dynamic>.from(item as Map),
      );

      expect(result.items, hasLength(1));
      expect(result.meta.total, 1);
      expect(result.meta.page, 1);
      expect(result.meta.totalPages, 1);
      expect(result.hasMore, isFalse);
    });

    test('throws ApiException when success is false', () async {
      dioAdapter.onGet(
        '/notices',
        (server) => server.reply(200, {
          'success': false,
          'error': {'code': 'FORBIDDEN', 'message': 'Access denied'},
        }),
        queryParameters: {'page': 1, 'limit': 20},
      );

      await expectLater(
        apiClient.getPaginatedJson<Map<String, dynamic>>(
          '/notices',
          query: {'page': 1, 'limit': 20},
          parseItem: (item) => Map<String, dynamic>.from(item as Map),
        ),
        throwsA(
          isA<ApiException>()
              .having((e) => e.code, 'code', 'FORBIDDEN')
              .having((e) => e.message, 'message', 'Access denied'),
        ),
      );
    });
  });

  group('Repository pagination limits and metadata', () {
    late MockTokenStorage mockStorage;
    late ApiClient apiClient;
    late DioAdapter dioAdapter;
    late TenantRepository tenantRepo;
    late GuardianRepository guardianRepo;

    setUp(() {
      mockStorage = MockTokenStorage();
      when(() => mockStorage.readAccessToken())
          .thenAnswer((_) async => 'valid_token');
      apiClient = ApiClient(storage: mockStorage);
      dioAdapter = DioAdapter(dio: apiClient.dio);
      tenantRepo = TenantRepository(apiClient);
      guardianRepo = GuardianRepository(apiClient);
    });

    test('myMealFeedback clamps limit to server max of 50', () async {
      dioAdapter.onGet(
        '/meals/feedback/my',
        (server) => server.reply(200, {
          'success': true,
          'data': [],
          'meta': {'total': 0, 'page': 1, 'limit': 50, 'totalPages': 0},
        }),
        queryParameters: {'page': 1, 'limit': 50},
      );

      final res = await tenantRepo.myMealFeedback(page: 1, limit: 999);
      expect(res.meta.limit, 50);
    });

    test('notices clamps limit to server max of 100 and floors page at 1',
        () async {
      dioAdapter.onGet(
        '/notices',
        (server) => server.reply(200, {
          'success': true,
          'data': [],
          'meta': {'total': 0, 'page': 1, 'limit': 100, 'totalPages': 0},
        }),
        queryParameters: {'page': 1, 'limit': 100},
      );

      final res = await tenantRepo.notices(page: 0, limit: 500);
      expect(res.meta.limit, 100);
      expect(res.meta.page, 1);
    });

    test('myNotifications enriches isRead per page and preserves meta',
        () async {
      dioAdapter.onGet(
        '/notifications',
        (server) => server.reply(200, {
          'success': true,
          'data': [
            {
              '_id': 'n-21',
              'title': 'Page 2 alert',
              'unreadBy': ['user-42'],
            },
            {
              '_id': 'n-22',
              'title': 'Page 2 read',
              'unreadBy': <String>[],
            },
          ],
          'meta': {'total': 42, 'page': 2, 'limit': 20, 'totalPages': 3},
        }),
        queryParameters: {'page': 2, 'limit': 20},
      );

      final res = await tenantRepo.myNotifications(
        page: 2,
        userId: 'user-42',
      );
      expect(res.meta.page, 2);
      expect(res.meta.total, 42);
      expect(res.hasMore, isTrue);
      expect(res.items[0]['isRead'], isFalse);
      expect(res.items[1]['isRead'], isTrue);
    });

    test('guardian wardLeaves preserves sharingLevel in meta.extra', () async {
      dioAdapter.onGet(
        '/guardians/me/ward/leaves',
        (server) => server.reply(200, {
          'success': true,
          'data': [
            {'_id': 'lv-2', 'status': 'pending'},
          ],
          'meta': {
            'total': 125,
            'page': 2,
            'limit': 100,
            'totalPages': 2,
            'sharingLevel': 'full',
          },
        }),
        queryParameters: {'page': 2, 'limit': 100},
      );

      final res = await guardianRepo.wardLeaves(page: 2);
      expect(res.items, hasLength(1));
      expect(res.meta.page, 2);
      expect(res.hasMore, isFalse);
      expect(res.meta.extra['sharingLevel'], 'full');
    });
  });
}
