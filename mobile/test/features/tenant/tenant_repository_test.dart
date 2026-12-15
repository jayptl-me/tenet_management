import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http_mock_adapter/http_mock_adapter.dart';
import 'package:mocktail/mocktail.dart';
import 'package:tenet_pg_portal/core/network/api_client.dart';
import 'package:tenet_pg_portal/core/storage/token_storage.dart';
import 'package:tenet_pg_portal/features/tenant/data/tenant_repository.dart';

class MockTokenStorage extends Mock implements TokenStorage {}

void main() {
  late MockTokenStorage mockStorage;
  late ApiClient apiClient;
  late DioAdapter dioAdapter;
  late TenantRepository repository;

  setUp(() {
    mockStorage = MockTokenStorage();
    when(() => mockStorage.readAccessToken())
        .thenAnswer((_) async => 'valid_tenant_token');
    apiClient = ApiClient(storage: mockStorage);
    dioAdapter = DioAdapter(dio: apiClient.dio);
    repository = TenantRepository(apiClient);
  });

  group('TenantRepository Complaints Flow', () {
    test('myComplaints fetches and parses list of complaints', () async {
      dioAdapter.onGet(
        '/complaints/my',
        (server) => server.reply(200, {
          'success': true,
          'data': [
            {
              'id': 'cmp-1',
              'title': 'Leaky faucet',
              'category': 'plumbing',
              'status': 'in_progress',
              'priority': 'medium',
            }
          ],
        }),
      );

      final complaints = await repository.myComplaints();
      expect(complaints.length, 1);
      expect(complaints.first['title'], 'Leaky faucet');
      expect(complaints.first['category'], 'plumbing');
    });

    test('createComplaint posts valid complaint payload', () async {
      dioAdapter.onPost(
        '/complaints',
        (server) => server.reply(201, {
          'success': true,
          'data': {'id': 'cmp-2'}
        }),
        data: {
          'roomId': 'room-101',
          'title': 'WiFi dropped',
          'description': 'Speed is below 1 Mbps in room 101',
          'category': 'wifi',
          'priority': 'high',
        },
      );

      await expectLater(
        repository.createComplaint(
          roomId: 'room-101',
          title: 'WiFi dropped',
          description: 'Speed is below 1 Mbps in room 101',
          category: 'wifi',
          priority: 'high',
        ),
        completes,
      );
    });

    test(
        'appendComplaintPhotos posts photos array to complaint photos endpoint',
        () async {
      dioAdapter.onPost(
        '/complaints/cmp-1/photos',
        (server) => server.reply(200, {
          'success': true,
          'data': {'id': 'cmp-1'}
        }),
        data: {
          'photos': ['https://example.com/photo1.jpg'],
        },
      );

      await expectLater(
        repository
            .appendComplaintPhotos('cmp-1', ['https://example.com/photo1.jpg']),
        completes,
      );
    });
  });

  group('TenantRepository Leaves Lifecycle', () {
    test('myLeaves returns list of submitted leave applications', () async {
      dioAdapter.onGet(
        '/leaves/my',
        (server) => server.reply(200, {
          'success': true,
          'data': [
            {
              'id': 'leave-1',
              'fromDate': '2026-03-01',
              'toDate': '2026-03-05',
              'reason': 'Visiting hometown for festival',
              'status': 'approved',
            }
          ],
        }),
      );

      final leaves = await repository.myLeaves();
      expect(leaves.length, 1);
      expect(leaves.first['status'], 'approved');
      expect(leaves.first['reason'], 'Visiting hometown for festival');
    });

    test('cancelLeave posts cancellation request for pending leave', () async {
      dioAdapter.onPost(
        '/leaves/leave-1/cancel',
        (server) => server.reply(200, {
          'success': true,
          'data': {'status': 'cancelled'}
        }),
        data: {},
      );

      await expectLater(repository.cancelLeave('leave-1'), completes);
    });
  });

  group('TenantRepository Payments and Invoices', () {
    test(
        'submitUtr posts UTR reference and returns the payment row the server wrote',
        () async {
      dioAdapter.onPost(
        '/payments/submit-utr',
        (server) => server.reply(200, {
          'success': true,
          'data': {
            '_id': 'pay-101',
            'amount': 8500,
            'status': 'pending_verification',
            'utrNumber': 'SBI123456789',
          },
        }),
        data: {
          'invoiceId': 'inv-100',
          'utrNumber': 'SBI123456789',
        },
      );

      final payment = await repository.submitUtr(
        invoiceId: 'inv-100',
        utrNumber: 'sbi123456789',
      );

      // The payment id is the anchor of the office receipt the portal shows.
      expect(payment, isNotNull);
      expect(payment!['_id'], 'pay-101');
      expect(payment['amount'], 8500);
      expect(payment['status'], 'pending_verification');
    });

    test('paymentReceipt queries payment receipt by id', () async {
      dioAdapter.onGet(
        '/payments/pay-100/receipt',
        (server) => server.reply(200, {
          'success': true,
          'data': {
            '_id': 'pay-100',
            'amount': 8500,
            'method': 'upi',
            'status': 'paid',
            'utrNumber': 'SBI123456789',
          },
        }),
      );

      final receipt = await repository.paymentReceipt('pay-100');
      expect(receipt, isNotNull);
      expect(receipt!['_id'], 'pay-100');
      expect(receipt['amount'], 8500);
      expect(receipt['method'], 'upi');
      expect(receipt['status'], 'paid');
    });
  });

  group('TenantRepository Electricity Readings', () {
    test('myElectricityReadings fetches and returns room readings', () async {
      dioAdapter.onGet(
        '/electricity/my',
        (server) => server.reply(200, {
          'success': true,
          'data': {
            'roomNumber': '101',
            'readings': [
              {
                'month': '2026-07',
                'previousReading': 1000,
                'currentReading': 1150,
                'unitsConsumed': 150,
                'ratePerUnit': 10,
                'roomTotalAmount': 1500,
                'occupantCount': 2,
                'tenantShare': 750,
                'status': 'finalized',
              }
            ],
          },
        }),
      );

      final data = await repository.myElectricityReadings();
      expect(data, isNotNull);
      expect(data!['roomNumber'], '101');
      final readings = data['readings'] as List;
      expect(readings.length, 1);
      expect(readings.first['tenantShare'], 750);
    });
  });

  group('TenantRepository Menus', () {
    test('weeklyMenus fetches and parses list of menu days', () async {
      dioAdapter.onGet(
        '/menus',
        (server) => server.reply(200, {
          'success': true,
          'data': [
            {
              'date': '2026-03-02',
              'dayOfWeek': 'Monday',
              'breakfast': {
                'items': ['Poha', 'Tea']
              },
              'lunch': {
                'items': ['Roti', 'Dal', 'Rice']
              },
              'dinner': {
                'items': ['Paneer', 'Roti']
              },
              'specialItem': 'Gulab Jamun',
              'isMessHoliday': false,
            }
          ],
        }),
        queryParameters: {'limit': 14},
      );

      final menus = await repository.weeklyMenus();
      expect(menus.length, 1);
      expect(menus.first['dayOfWeek'], 'Monday');
      expect(menus.first['specialItem'], 'Gulab Jamun');
    });
  });

  group('TenantRepository Notifications Flow', () {
    test('unreadNotificationCount fetches count from unread-count endpoint',
        () async {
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

    test('myNotifications fetches notification list and derives isRead',
        () async {
      dioAdapter.onGet(
        '/notifications',
        (server) => server.reply(200, {
          'success': true,
          'data': [
            {
              'id': 'notif-1',
              'title': 'Emergency Fire Drill',
              'body': 'Evacuate via stairs at 4 PM',
              'type': 'emergency',
              'unreadBy': ['user-123'],
              'isRead': false,
            },
            {
              'id': 'notif-2',
              'title': 'Maintenance update',
              'body': 'Water pipeline repair complete',
              'type': 'service_update',
              'unreadBy': [],
              'isRead': true,
            }
          ],
        }),
      );

      final list = await repository.myNotifications(userId: 'user-123');
      expect(list.length, 2);
      expect(list[0]['id'], 'notif-1');
      expect(list[0]['isRead'], false);
      expect(list[1]['id'], 'notif-2');
      expect(list[1]['isRead'], true);
    });

    test('markNotificationRead sends PATCH to read endpoint', () async {
      dioAdapter.onPatch(
        '/notifications/notif-1/read',
        (server) => server.reply(200, {'success': true}),
        data: {},
      );

      await expectLater(repository.markNotificationRead('notif-1'), completes);
    });

    test('markAllNotificationsRead sends PATCH to read-all endpoint', () async {
      dioAdapter.onPatch(
        '/notifications/read-all',
        (server) => server.reply(200, {'success': true}),
        data: {},
      );

      await expectLater(repository.markAllNotificationsRead(), completes);
    });
  });

  group('TenantRepository KYC Document Upload', () {
    Future<FormData> captureKycUpload({
      required List<int> bytes,
      required String filename,
      required String docType,
      String? contentType,
      String? idNumberMasked,
      String responseUrl = 'https://cdn.example/kyc/stored',
    }) async {
      final client = ApiClient(storage: mockStorage);
      final repo = TenantRepository(client);
      RequestOptions? captured;
      client.dio.interceptors.add(
        InterceptorsWrapper(
          onRequest: (options, handler) {
            captured = options;
            handler.resolve(
              Response<Map<String, dynamic>>(
                requestOptions: options,
                statusCode: 200,
                data: {
                  'success': true,
                  'data': {'url': responseUrl},
                },
              ),
            );
          },
        ),
      );

      final url = await repo.uploadKycDocument(
        bytes: bytes,
        filename: filename,
        docType: docType,
        contentType: contentType,
        idNumberMasked: idNumberMasked,
      );

      expect(url, responseUrl);
      expect(captured, isNotNull);
      expect(captured!.path, '/tenants/me/documents');
      expect(captured!.data, isA<FormData>());
      return captured!.data as FormData;
    }

    test('uploads bytes with docType and optional idNumberMasked without consentGiven',
        () async {
      final formData = await captureKycUpload(
        bytes: const [0x25, 0x50, 0x44, 0x46],
        filename: 'aadhaar.pdf',
        docType: 'aadhaar',
        idNumberMasked: '  XXXX-XXXX-1234  ',
      );

      final fieldMap = {
        for (final entry in formData.fields) entry.key: entry.value,
      };
      expect(fieldMap, {
        'docType': 'aadhaar',
        'idNumberMasked': 'XXXX-XXXX-1234',
      });
      expect(fieldMap.containsKey('consentGiven'), isFalse);
      expect(formData.files.single.key, 'file');
      expect(formData.files.single.value.filename, 'aadhaar.pdf');
      expect(formData.files.single.value.length, 4);
      expect(
        formData.files.single.value.contentType?.mimeType,
        'application/pdf',
      );
    });

    test('omits idNumberMasked when null or blank', () async {
      final formData = await captureKycUpload(
        bytes: const [1, 2, 3],
        filename: 'selfie.png',
        docType: 'photo',
        idNumberMasked: '   ',
      );

      final fieldMap = {
        for (final entry in formData.fields) entry.key: entry.value,
      };
      expect(fieldMap, {'docType': 'photo'});
      expect(fieldMap.containsKey('consentGiven'), isFalse);
    });

    test('infers MIME types for JPEG, PNG, WebP, and PDF when contentType is omitted',
        () async {
      final cases = <String, String>{
        'id_front.jpg': 'image/jpeg',
        'id_front.JPEG': 'image/jpeg',
        'id_front.png': 'image/png',
        'id_front.webp': 'image/webp',
        'id_front.pdf': 'application/pdf',
      };

      for (final entry in cases.entries) {
        final formData = await captureKycUpload(
          bytes: const [1, 2, 3, 4],
          filename: entry.key,
          docType: 'aadhaar',
        );
        expect(
          formData.files.single.value.contentType?.mimeType,
          entry.value,
          reason: 'Expected ${entry.value} for ${entry.key}',
        );
      }
    });

    test('uses explicit contentType when provided', () async {
      final formData = await captureKycUpload(
        bytes: const [1, 2, 3],
        filename: 'scan',
        docType: 'passport',
        contentType: 'application/pdf',
      );

      expect(
        formData.files.single.value.contentType?.mimeType,
        'application/pdf',
      );
    });
  });

  group('TenantRepository Guardian Sharing (U3)', () {
    test('myPrivacyState returns every level plus the review flag', () async {
      dioAdapter.onGet(
        '/tenants/me/privacy',
        (server) => server.reply(200, {
          'success': true,
          'data': {
            'guardianLeaveSharing': 'hidden',
            'guardianDuesSharing': 'summary',
            'guardianAttendanceSharing': 'dates_status',
            'legacySharingReviewNeeded': true,
            'isMinor': false,
          },
        }),
      );

      final state = await repository.myPrivacyState();
      expect(state['guardianDuesSharing'], 'summary');
      expect(state['legacySharingReviewNeeded'], isTrue);
    });

    test('updateMyDuesPrivacy PATCHes only the dues field', () async {
      dioAdapter.onPatch(
        '/tenants/me/privacy',
        (server) => server.reply(200, {
          'success': true,
          'data': {'guardianDuesSharing': 'full'},
        }),
        data: {'guardianDuesSharing': 'full'},
      );

      final state = await repository.updateMyDuesPrivacy('full');
      expect(state['guardianDuesSharing'], 'full');
    });

    test('myGuardians unwraps the guardians list', () async {
      dioAdapter.onGet(
        '/tenants/me/guardians',
        (server) => server.reply(200, {
          'success': true,
          'data': {
            'guardians': [
              {
                '_id': 'g1',
                'name': 'Father',
                'relation': 'father',
                'isActive': true
              },
            ],
            'sharing': {'dues': 'full'},
          },
        }),
      );

      final guardians = await repository.myGuardians();
      expect(guardians, hasLength(1));
      expect(guardians.first['name'], 'Father');
    });

    test('disconnectMyGuardian DELETEs the link', () async {
      dioAdapter.onDelete(
        '/tenants/me/guardians/g1',
        (server) => server.reply(200, {
          'success': true,
          'data': {'_id': 'g1', 'isActive': false},
        }),
      );

      expect(await repository.disconnectMyGuardian('g1'), isTrue);
    });
  });
}
