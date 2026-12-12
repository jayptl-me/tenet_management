import 'package:flutter_test/flutter_test.dart';
import 'package:http_mock_adapter/http_mock_adapter.dart';
import 'package:mocktail/mocktail.dart';
import 'package:tenet_pg_portal/core/network/api_client.dart';
import 'package:tenet_pg_portal/core/storage/token_storage.dart';
import 'package:tenet_pg_portal/features/visitor/data/visitor_repository.dart';

class MockTokenStorage extends Mock implements TokenStorage {}

void main() {
  late MockTokenStorage mockStorage;
  late ApiClient apiClient;
  late DioAdapter dioAdapter;
  late VisitorRepository repository;

  setUp(() {
    mockStorage = MockTokenStorage();
    when(() => mockStorage.readAccessToken())
        .thenAnswer((_) async => 'valid_tenant_token');
    apiClient = ApiClient(storage: mockStorage);
    dioAdapter = DioAdapter(dio: apiClient.dio);
    repository = VisitorRepository(apiClient);
  });

  group('VisitorRepository', () {
    test('myVisitors returns list of visitor maps', () async {
      dioAdapter.onGet(
        '/visitors/my',
        (server) => server.reply(200, {
          'success': true,
          'data': [
            {
              '_id': 'v-1',
              'visitorName': 'Ananya Verma',
              'visitorPhone': '+919876543210',
              'purpose': 'Family visit',
              'status': 'expected',
            },
            {
              '_id': 'v-2',
              'visitorName': 'Karan Patel',
              'visitorPhone': '+919812345678',
              'purpose': 'Delivery',
              'status': 'departed',
            },
          ],
        }),
      );

      final rows = await repository.myVisitors();
      expect(rows, hasLength(2));
      expect(rows.first['_id'], 'v-1');
      expect(rows.first['visitorName'], 'Ananya Verma');
      expect(rows.last['status'], 'departed');
    });

    test('myVisitors returns empty list when payload data is not a list',
        () async {
      dioAdapter.onGet(
        '/visitors/my',
        (server) => server.reply(200, {
          'success': true,
          'data': <String, dynamic>{},
        }),
      );

      final rows = await repository.myVisitors();
      expect(rows, isEmpty);
    });

    test('createVisitor posts visitor payload with tenantId', () async {
      const expectedArrival = '2026-12-12T05:00:00.000Z';
      dioAdapter.onPost(
        '/visitors',
        (server) => server.reply(201, {
          'success': true,
          'data': {
            '_id': 'v-new-1',
            'tenantId': 't-123',
            'visitorName': 'Ananya Verma',
            'visitorPhone': '+919876543210',
            'purpose': 'Family visit',
            'expectedArrival': expectedArrival,
            'status': 'expected',
          },
        }),
        data: {
          'visitorName': 'Ananya Verma',
          'visitorPhone': '+919876543210',
          'purpose': 'Family visit',
          'expectedArrival': expectedArrival,
          'tenantId': 't-123',
        },
      );

      final created = await repository.createVisitor(
        tenantId: 't-123',
        visitorName: 'Ananya Verma',
        visitorPhone: '+919876543210',
        purpose: 'Family visit',
        expectedArrival: expectedArrival,
      );

      expect(created['_id'], 'v-new-1');
      expect(created['status'], 'expected');
    });

    test('createVisitor omits tenantId when null or empty', () async {
      const expectedArrival = '2026-12-12T05:00:00.000Z';
      dioAdapter.onPost(
        '/visitors',
        (server) => server.reply(201, {
          'success': true,
          'data': {
            '_id': 'v-new-2',
            'visitorName': 'Meera Nair',
            'status': 'expected',
          },
        }),
        data: {
          'visitorName': 'Meera Nair',
          'visitorPhone': '+919876500001',
          'purpose': 'Maintenance',
          'expectedArrival': expectedArrival,
        },
      );

      final created = await repository.createVisitor(
        tenantId: '',
        visitorName: 'Meera Nair',
        visitorPhone: '+919876500001',
        purpose: 'Maintenance',
        expectedArrival: expectedArrival,
      );

      expect(created['_id'], 'v-new-2');
    });

    test('getById fetches visitor details including virtual tenant', () async {
      dioAdapter.onGet(
        '/visitors/675a1b2c3d4e5f6a7b9a4c2f',
        (server) => server.reply(200, {
          'success': true,
          'data': {
            '_id': '675a1b2c3d4e5f6a7b9a4c2f',
            'tenantId': 'tenant-1',
            'visitorName': 'Ananya Verma',
            'visitorPhone': '+919876543210',
            'purpose': 'Family visit',
            'status': 'expected',
            'tenant': {
              'user': {'name': 'Rahul Sharma'},
              'room': {'roomNumber': 'R02'},
            },
          },
        }),
      );

      final visitor = await repository.getById('675a1b2c3d4e5f6a7b9a4c2f');
      expect(visitor['_id'], '675a1b2c3d4e5f6a7b9a4c2f');
      expect(visitor['tenant'], isA<Map>());
      expect((visitor['tenant'] as Map)['user']['name'], 'Rahul Sharma');
    });

    test('markArrive posts to arrive endpoint', () async {
      dioAdapter.onPost(
        '/visitors/v-1/arrive',
        (server) => server.reply(200, {'success': true, 'data': null}),
        data: const <String, dynamic>{},
      );

      await expectLater(repository.markArrive('v-1'), completes);
    });

    test('markDepart posts to depart endpoint', () async {
      dioAdapter.onPost(
        '/visitors/v-1/depart',
        (server) => server.reply(200, {'success': true, 'data': null}),
        data: const <String, dynamic>{},
      );

      await expectLater(repository.markDepart('v-1'), completes);
    });

    test('cancel posts to cancel endpoint', () async {
      dioAdapter.onPost(
        '/visitors/v-1/cancel',
        (server) => server.reply(200, {'success': true, 'data': null}),
        data: const <String, dynamic>{},
      );

      await expectLater(repository.cancel('v-1'), completes);
    });
  });
}
