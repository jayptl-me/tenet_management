import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:mocktail/mocktail.dart';
import 'package:tenet_pg_portal/core/models/user.dart';
import 'package:tenet_pg_portal/core/network/api_exception.dart';
import 'package:tenet_pg_portal/core/network/paginated_response.dart';
import 'package:tenet_pg_portal/features/auth/providers/auth_provider.dart';
import 'package:tenet_pg_portal/features/guardian/data/guardian_repository.dart';
import 'package:tenet_pg_portal/features/guardian/presentation/ward_attendance_screen.dart';
import 'package:tenet_pg_portal/features/guardian/presentation/ward_screen.dart';
import 'package:tenet_pg_portal/features/tenant/data/tenant_repository.dart';
import 'package:tenet_pg_portal/features/tenant/presentation/attendance_screen.dart';
import 'package:tenet_pg_portal/features/tenant/presentation/leaves_screen.dart';
import 'package:tenet_pg_portal/features/tenant/presentation/notices_screen.dart';
import 'package:tenet_pg_portal/features/tenant/presentation/washing_machines_screen.dart';

class MockTenantRepository extends Mock implements TenantRepository {}

class MockGuardianRepository extends Mock implements GuardianRepository {}

class AuthNotifierMock extends StateNotifier<AuthState>
    implements AuthNotifier {
  AuthNotifierMock(super.initialState);

  @override
  Future<void> restore() async {}

  @override
  Future<void> login(String email, String password) async {}

  @override
  Future<void> refreshUser() async {}

  @override
  Future<String?> ensureTenantId() async => state.user?.tenantId;

  @override
  Future<void> logout() async {}
}

AuthState _tenantAuthState() => const AuthState(
      user: AppUser(
        id: 'u-1',
        name: 'Test Tenant',
        email: 'tenant@pg.com',
        phone: '+919876543210',
        role: AppRole.tenant,
        isActive: true,
        tenantId: 'tenant-100',
      ),
      isLoading: false,
    );

AuthState _guardianAuthState() => const AuthState(
      user: AppUser(
        id: 'g-1',
        name: 'Test Guardian',
        email: 'guardian@pg.com',
        phone: '+919876543211',
        role: AppRole.guardian,
        isActive: true,
      ),
      isLoading: false,
    );

void main() {
  testWidgets(
    'TenantNoticesScreen loads page 2, deduplicates overlapping rows, and resets on refresh',
    (tester) async {
      final repo = MockTenantRepository();
      final requestedPages = <int>[];

      when(() => repo.notices(page: any(named: 'page'))).thenAnswer((inv) async {
        final page = inv.namedArguments[#page] as int? ?? 1;
        requestedPages.add(page);
        if (page == 1) {
          return PaginatedResponse(
            items: [
              {
                '_id': 'n-1',
                'title': 'Water Tank Maintenance',
                'content': 'Closed 10 AM to 2 PM',
                'createdAt': '2026-04-01T08:00:00Z',
              },
              {
                '_id': 'n-2',
                'title': 'Rent Reminder',
                'content': 'Due by 5th',
                'createdAt': '2026-04-02T08:00:00Z',
              },
            ],
            meta: const PaginationMeta(
              total: 3,
              page: 1,
              limit: 2,
              totalPages: 2,
            ),
          );
        }
        return PaginatedResponse(
          items: [
            // Overlap with page 1 should be deduplicated
            {
              '_id': 'n-2',
              'title': 'Rent Reminder',
              'content': 'Due by 5th',
              'createdAt': '2026-04-02T08:00:00Z',
            },
            {
              '_id': 'n-3',
              'title': 'WiFi Upgrade',
              'content': 'Router swap at 4 PM',
              'createdAt': '2026-04-03T08:00:00Z',
            },
          ],
          meta: const PaginationMeta(
            total: 3,
            page: 2,
            limit: 2,
            totalPages: 2,
          ),
        );
      });

      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            tenantRepositoryProvider.overrideWithValue(repo),
            authProvider.overrideWith((_) => AuthNotifierMock(_tenantAuthState())),
          ],
          child: const MaterialApp(home: TenantNoticesScreen()),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('Water Tank Maintenance'), findsOneWidget);
      expect(find.text('Rent Reminder'), findsOneWidget);
      expect(find.text('Showing 2 of 3'), findsOneWidget);
      expect(find.text('Load more'), findsOneWidget);

      await tester.tap(find.text('Load more'));
      await tester.pumpAndSettle();

      expect(requestedPages, [1, 2]);
      expect(find.text('WiFi Upgrade'), findsOneWidget);
      expect(find.text('Rent Reminder'), findsOneWidget); // deduplicated
      expect(find.text('Showing 3 of 3'), findsOneWidget);
      expect(find.text('All records shown'), findsOneWidget);
      expect(find.text('Load more'), findsNothing);

      // Pull to refresh resets back to page 1.
      await tester.drag(find.byType(ListView), const Offset(0, 320));
      await tester.pumpAndSettle();

      expect(requestedPages, [1, 2, 1]);
      expect(find.text('WiFi Upgrade'), findsNothing);
      expect(find.text('Showing 2 of 3'), findsOneWidget);
    },
  );

  testWidgets(
    'TenantNoticesScreen guards against concurrent load-more requests',
    (tester) async {
      final repo = MockTenantRepository();
      final page2Completer =
          Completer<PaginatedResponse<Map<String, dynamic>>>();
      var page2Calls = 0;

      when(() => repo.notices(page: 1)).thenAnswer(
        (_) async => PaginatedResponse(
          items: [
            {'_id': 'n-1', 'title': 'Notice 1', 'content': 'Body 1'},
          ],
          meta: const PaginationMeta(total: 2, page: 1, limit: 1, totalPages: 2),
        ),
      );
      when(() => repo.notices(page: 2)).thenAnswer((_) {
        page2Calls++;
        return page2Completer.future;
      });

      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            tenantRepositoryProvider.overrideWithValue(repo),
            authProvider.overrideWith((_) => AuthNotifierMock(_tenantAuthState())),
          ],
          child: const MaterialApp(home: TenantNoticesScreen()),
        ),
      );
      await tester.pumpAndSettle();

      await tester.tap(find.text('Load more'));
      await tester.pump();

      expect(page2Calls, 1);
      expect(find.byType(CircularProgressIndicator), findsOneWidget);
      expect(find.text('Load more'), findsNothing);

      page2Completer.complete(
        PaginatedResponse(
          items: [
            {'_id': 'n-2', 'title': 'Notice 2', 'content': 'Body 2'},
          ],
          meta: const PaginationMeta(total: 2, page: 2, limit: 1, totalPages: 2),
        ),
      );
      await tester.pumpAndSettle();

      expect(page2Calls, 1);
      expect(find.text('Notice 2'), findsOneWidget);
    },
  );

  testWidgets(
    'TenantLeavesScreen preserves page 1 items on page 2 error and recovers on Retry',
    (tester) async {
      final repo = MockTenantRepository();
      var page2Attempts = 0;

      when(() => repo.myPrivacy()).thenAnswer((_) async => 'hidden');
      when(() => repo.myLeaves(page: 1)).thenAnswer(
        (_) async => PaginatedResponse(
          items: [
            {
              '_id': 'lv-1',
              'fromDate': '2026-04-10T00:00:00Z',
              'toDate': '2026-04-12T00:00:00Z',
              'reason': 'First leave',
              'status': 'approved',
            },
          ],
          meta: const PaginationMeta(total: 2, page: 1, limit: 1, totalPages: 2),
        ),
      );
      when(() => repo.myLeaves(page: 2)).thenAnswer((_) async {
        page2Attempts++;
        if (page2Attempts == 1) {
          throw ApiException(message: 'Temporary timeout', statusCode: 504);
        }
        return PaginatedResponse(
          items: [
            {
              '_id': 'lv-2',
              'fromDate': '2026-04-18T00:00:00Z',
              'toDate': '2026-04-20T00:00:00Z',
              'reason': 'Second leave',
              'status': 'pending',
            },
          ],
          meta: const PaginationMeta(total: 2, page: 2, limit: 1, totalPages: 2),
        );
      });

      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            tenantRepositoryProvider.overrideWithValue(repo),
            authProvider.overrideWith((_) => AuthNotifierMock(_tenantAuthState())),
          ],
          child: const MaterialApp(home: TenantLeavesScreen()),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('First leave'), findsOneWidget);
      await tester.tap(find.text('Load more'));
      await tester.pumpAndSettle();

      // Page 1 remains visible; inline error + Retry appear in footer.
      expect(find.text('First leave'), findsOneWidget);
      expect(find.text('Temporary timeout'), findsOneWidget);
      expect(find.text('Retry'), findsOneWidget);

      await tester.tap(find.text('Retry'));
      await tester.pumpAndSettle();

      expect(page2Attempts, 2);
      expect(find.text('First leave'), findsOneWidget);
      expect(find.text('Second leave'), findsOneWidget);
      expect(find.text('All records shown'), findsOneWidget);
    },
  );

  testWidgets(
    'TenantAttendanceScreen forwards status filter to server and resets pagination',
    (tester) async {
      final repo = MockTenantRepository();
      final recordedCalls = <(int, String?)>[];

      when(
        () => repo.myAttendance(
          page: any(named: 'page'),
          fromDate: any(named: 'fromDate'),
          toDate: any(named: 'toDate'),
          status: any(named: 'status'),
          limit: any(named: 'limit'),
        ),
      ).thenAnswer((inv) async {
        final page = inv.namedArguments[#page] as int? ?? 1;
        final status = inv.namedArguments[#status] as String?;
        recordedCalls.add((page, status));
        if (status == 'absent') {
          return PaginatedResponse(
            items: [
              {
                '_id': 'att-abs-1',
                'date': '2026-04-04T00:00:00Z',
                'status': 'absent',
              },
            ],
            meta: const PaginationMeta(
              total: 1,
              page: 1,
              limit: 20,
              totalPages: 1,
            ),
          );
        }
        return PaginatedResponse(
          items: [
            {
              '_id': 'att-1',
              'date': '2026-04-05T00:00:00Z',
              'status': 'present',
            },
          ],
          meta: const PaginationMeta(
            total: 3,
            page: 1,
            limit: 1,
            totalPages: 3,
          ),
        );
      });

      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            tenantRepositoryProvider.overrideWithValue(repo),
            authProvider.overrideWith((_) => AuthNotifierMock(_tenantAuthState())),
          ],
          child: const MaterialApp(home: TenantAttendanceScreen()),
        ),
      );
      await tester.pumpAndSettle();

      expect(recordedCalls, [(1, null)]);
      expect(find.text('Showing 1 of 3'), findsOneWidget);

      await tester.tap(find.widgetWithText(ChoiceChip, 'absent'));
      await tester.pumpAndSettle();

      expect(recordedCalls, [(1, null), (1, 'absent')]);
      expect(find.text('Showing 1 of 1'), findsOneWidget);
      expect(find.text('All records shown'), findsOneWidget);
    },
  );

  testWidgets(
    'GuardianAttendanceScreen loads next page and appends records',
    (tester) async {
      final repo = MockGuardianRepository();

      when(
        () => repo.wardAttendance(
          page: 1,
          limit: any(named: 'limit'),
          fromDate: any(named: 'fromDate'),
          toDate: any(named: 'toDate'),
        ),
      ).thenAnswer(
        (_) async => PaginatedResponse(
          items: [
            {
              '_id': 'wa-1',
              'date': '2026-04-05T00:00:00Z',
              'status': 'present',
            },
          ],
          meta: const PaginationMeta(total: 2, page: 1, limit: 1, totalPages: 2),
        ),
      );
      when(
        () => repo.wardAttendance(
          page: 2,
          limit: any(named: 'limit'),
          fromDate: any(named: 'fromDate'),
          toDate: any(named: 'toDate'),
        ),
      ).thenAnswer(
        (_) async => PaginatedResponse(
          items: [
            {
              '_id': 'wa-2',
              'date': '2026-04-04T00:00:00Z',
              'status': 'late',
            },
          ],
          meta: const PaginationMeta(total: 2, page: 2, limit: 1, totalPages: 2),
        ),
      );

      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            guardianRepositoryProvider.overrideWithValue(repo),
            authProvider
                .overrideWith((_) => AuthNotifierMock(_guardianAuthState())),
          ],
          child: const MaterialApp(home: GuardianAttendanceScreen()),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('Showing 1 of 2'), findsOneWidget);
      await tester.tap(find.text('Load more'));
      await tester.pumpAndSettle();

      expect(find.text('Showing 2 of 2'), findsOneWidget);
      expect(find.text('All records shown'), findsOneWidget);
    },
  );

  testWidgets(
    'TenantWashingMachinesScreen treats 404 floor fallback as a single page without Load more',
    (tester) async {
      final repo = MockTenantRepository();
      final fixedNow = DateTime.utc(2026, 12, 10, 4, 0, 0);

      when(() => repo.myAuthProfile())
          .thenAnswer((_) async => {'tenantId': 'tenant-100'});
      when(() => repo.myWashingMachines(page: any(named: 'page')))
          .thenThrow(ApiException(message: 'Not found', statusCode: 404));
      when(() => repo.myFloorId('tenant-100'))
          .thenAnswer((_) async => 'floor-2');
      when(() => repo.floorWashingMachines('floor-2')).thenAnswer(
        (_) async => {
          'floor': {'label': 'Floor 2', 'floorNumber': 2},
          'machines': [
            {
              '_id': 'm-1',
              'machineNumber': '1',
              'status': 'available',
            },
          ],
        },
      );

      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            tenantRepositoryProvider.overrideWithValue(repo),
            authProvider.overrideWith((_) => AuthNotifierMock(_tenantAuthState())),
          ],
          child: MaterialApp(
            home: TenantWashingMachinesScreen(now: () => fixedNow),
          ),
        ),
      );
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 50));

      expect(find.text('Machine 1'), findsOneWidget);
      expect(find.text('Load more'), findsNothing);
      expect(find.text('All records shown'), findsOneWidget);
    },
  );
}
