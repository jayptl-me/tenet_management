import 'package:flutter_test/flutter_test.dart';
import 'package:http_mock_adapter/http_mock_adapter.dart';
import 'package:mocktail/mocktail.dart';
import 'package:tenet_pg_portal/core/network/api_client.dart';
import 'package:tenet_pg_portal/core/storage/token_storage.dart';
import 'package:tenet_pg_portal/features/guardian/data/guardian_repository.dart';

class MockTokenStorage extends Mock implements TokenStorage {}

void main() {
  late MockTokenStorage mockStorage;
  late ApiClient apiClient;
  late DioAdapter dioAdapter;
  late GuardianRepository repository;

  setUp(() {
    mockStorage = MockTokenStorage();
    when(() => mockStorage.readAccessToken()).thenAnswer((_) async => 'valid_guardian_token');
    apiClient = ApiClient(storage: mockStorage);
    dioAdapter = DioAdapter(dio: apiClient.dio);
    repository = GuardianRepository(apiClient);
  });

  group('GuardianRepository Ward and Attendance Flows', () {
    test('ward fetches ward details successfully', () async {
      dioAdapter.onGet(
        '/guardians/me/ward',
        (server) => server.reply(200, {
          'success': true,
          'data': {
            'id': 'tenant-456',
            'name': 'Student Ward',
            'roomNumber': '102',
            'sharingType': 2,
            'bedId': 'B',
          },
        }),
      );

      final ward = await repository.ward();
      expect(ward, isNotNull);
      expect(ward!['name'], 'Student Ward');
      expect(ward['roomNumber'], '102');
    });

    test('wardAttendance fetches attendance history of ward', () async {
      dioAdapter.onGet(
        '/guardians/me/ward/attendance',
        (server) => server.reply(200, {
          'success': true,
          'data': [
            {
              'id': 'att-1',
              'date': '2026-05-10',
              'status': 'present',
              'checkIn': '2026-05-10T08:30:00Z',
            },
            {
              'id': 'att-2',
              'date': '2026-05-09',
              'status': 'absent',
            },
          ],
        }),
      );

      final history = await repository.wardAttendance();
      expect(history.length, 2);
      expect(history.first['id'], 'att-1');
      expect(history.first['status'], 'present');
    });

    test('notices fetches targeted notice feed for guardian', () async {
      dioAdapter.onGet(
        '/notices',
        (server) => server.reply(200, {
          'success': true,
          'data': [
            {
              'id': 'notice-1',
              'title': 'PG Annual General Meeting',
              'content': 'Parents & guardians are invited to the meeting on Saturday',
              'priority': 'normal',
            }
          ],
        }),
      );

      final notices = await repository.notices();
      expect(notices.length, 1);
      expect(notices.first['title'], 'PG Annual General Meeting');
    });

    test('unreadNotificationCount parses unread count', () async {
      dioAdapter.onGet(
        '/notifications/unread-count',
        (server) => server.reply(200, {
          'success': true,
          'data': {'count': 4},
        }),
      );

      final count = await repository.unreadNotificationCount();
      expect(count, 4);
    });

    test('myNotifications fetches and derives read state', () async {
      dioAdapter.onGet(
        '/notifications',
        (server) => server.reply(200, {
          'success': true,
          'data': [
            {
              'id': 'notif-1',
              'title': 'Emergency Alert',
              'body': 'Water tank maintenance',
              'type': 'emergency',
              'unreadBy': ['guardian-1'],
            },
            {
              'id': 'notif-2',
              'title': 'Old Notice',
              'body': 'Already read',
              'type': 'announcement',
              'unreadBy': [],
            },
          ],
        }),
      );

      final rows = await repository.myNotifications(userId: 'guardian-1');
      expect(rows.length, 2);
      expect(rows[0]['isRead'], false);
      expect(rows[1]['isRead'], true);
    });

    test('markNotificationRead and markAllNotificationsRead call patch endpoints', () async {
      dioAdapter.onPatch(
        '/notifications/notif-1/read',
        (server) => server.reply(200, {'success': true}),
        data: const {},
      );
      dioAdapter.onPatch(
        '/notifications/read-all',
        (server) => server.reply(200, {'success': true}),
        data: const {},
      );

      await repository.markNotificationRead('notif-1');
      await repository.markAllNotificationsRead();
    });
  });
}
