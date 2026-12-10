import 'package:flutter_test/flutter_test.dart';
import 'package:http_mock_adapter/http_mock_adapter.dart';
import 'package:mocktail/mocktail.dart';
import 'package:tenet_pg_portal/core/network/api_client.dart';
import 'package:tenet_pg_portal/core/network/api_exception.dart';
import 'package:tenet_pg_portal/core/storage/token_storage.dart';
import 'package:tenet_pg_portal/features/guardian/models/ward.dart';
import 'package:tenet_pg_portal/features/shared/models/attendance.dart';
import 'package:tenet_pg_portal/features/shared/models/notice.dart';
import 'package:tenet_pg_portal/features/tenant/data/tenant_repository.dart';
import 'package:tenet_pg_portal/features/tenant/models/models.dart';
import 'package:tenet_pg_portal/features/visitor/models/visitor.dart';

class MockTokenStorage extends Mock implements TokenStorage {}

void main() {
  group('Domain models fromJson tolerance and Equatable equality', () {
    test('Invoice handles partial JSON and computes remainingDue / needsPayment',
        () {
      final inv = Invoice.fromJson({
        '_id': 'inv-1',
        'invoiceNumber': 'INV-001',
        'month': '2026-08',
        'status': 'partial',
        'totalAmount': 10000,
        'paidAmount': 4000,
      });

      expect(inv.id, 'inv-1');
      expect(inv.remainingDue, 6000);
      expect(inv.needsPayment, true);
      expect(
        inv,
        equals(
          const Invoice(
            id: 'inv-1',
            invoiceNumber: 'INV-001',
            month: '2026-08',
            status: 'partial',
            totalAmount: 10000,
            paidAmount: 4000,
          ),
        ),
      );
    });

    test('All models tolerate empty JSON without throwing', () {
      expect(Invoice.fromJson(const {}).id, '');
      expect(Payment.fromJson(const {}).amount, 0);
      expect(PaymentQr.fromJson(const {}).upiId, isNull);
      expect(PaymentReceipt.fromJson(const {}).tenantName, 'Tenant');
      expect(Complaint.fromJson(const {}).title, 'Complaint');
      expect(DailyMenu.fromJson(const {}).breakfast, isEmpty);
      expect(MealFeedback.fromJson(const {}).rating, 0);
      expect(LeaveApplication.fromJson(const {}).isPending, false);
      expect(LaundrySlot.fromJson(const {}).status, '');
      expect(WashingMachine.fromJson(const {}).status, 'available');
      expect(FacilityService.fromJson(const <String, dynamic>{}).status, 'operational');
      expect(NotificationItem.fromJson(const {}).isRead, false);
      expect(TenantProfile.fromJson(const {}).documents.isVerified, false);
      expect(RoomDetails.fromJson(const {}).beds, isEmpty);
      expect(ElectricityReadingsResponse.fromJson(const {}).readings, isEmpty);
      expect(WardOverview.fromJson(const {}).isActive, false);
      expect(Visitor.fromJson(const {}).status, '');
      expect(Notice.fromJson(const {}).title, 'Notice');
      expect(AttendanceRecord.fromJson(const {}).status, '--');
    });

    test('TenantProfile resolves roomId from either nested room or flat roomId',
        () {
      final nested = TenantProfile.fromJson({
        '_id': 't-1',
        'room': {'_id': 'r-101', 'roomNumber': '101'},
      });
      final flat = TenantProfile.fromJson({
        '_id': 't-2',
        'roomId': 'r-202',
      });

      expect(nested.resolvedRoomId, 'r-101');
      expect(flat.resolvedRoomId, 'r-202');
    });
  });

  group('TenantRepository error propagation', () {
    late MockTokenStorage mockStorage;
    late ApiClient apiClient;
    late DioAdapter dioAdapter;
    late TenantRepository repository;

    setUp(() {
      mockStorage = MockTokenStorage();
      when(() => mockStorage.readAccessToken())
          .thenAnswer((_) async => 'valid_token');
      apiClient = ApiClient(storage: mockStorage);
      dioAdapter = DioAdapter(dio: apiClient.dio);
      repository = TenantRepository(apiClient);
    });

    test('todayMenu returns null on 404', () async {
      dioAdapter.onGet(
        '/menus/today',
        (server) => server.reply(404, {
          'success': false,
          'error': {'message': 'No menu published'},
        }),
      );

      final menu = await repository.todayMenu();
      expect(menu, isNull);
    });

    test('todayMenu rethrows non-404 ApiException', () async {
      dioAdapter.onGet(
        '/menus/today',
        (server) => server.reply(500, {
          'success': false,
          'error': {'message': 'Server error'},
        }),
      );

      await expectLater(
        repository.todayMenu(),
        throwsA(isA<ApiException>()),
      );
    });

    test('invoiceDetail propagates ApiException instead of returning null',
        () async {
      dioAdapter.onGet(
        '/invoices/inv-404',
        (server) => server.reply(500, {
          'success': false,
          'error': {'message': 'Database unavailable'},
        }),
      );

      await expectLater(
        repository.invoiceDetail('inv-404'),
        throwsA(isA<ApiException>()),
      );
    });

    test('weeklyMenus propagates ApiException instead of returning empty list',
        () async {
      dioAdapter.onGet(
        '/menus',
        (server) => server.reply(503, {
          'success': false,
          'error': {'message': 'Service unavailable'},
        }),
        queryParameters: {'limit': 14},
      );

      await expectLater(
        repository.weeklyMenus(),
        throwsA(isA<ApiException>()),
      );
    });

    test('tenantProfile propagates ApiException instead of returning null',
        () async {
      dioAdapter.onGet(
        '/tenants/t-1',
        (server) => server.reply(500, {
          'success': false,
          'error': {'message': 'Internal failure'},
        }),
      );

      await expectLater(
        repository.tenantProfile('t-1'),
        throwsA(isA<ApiException>()),
      );
    });
  });
}
