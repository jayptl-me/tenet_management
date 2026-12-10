import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:mocktail/mocktail.dart';
import 'package:tenet_pg_portal/core/config/app_features.dart';
import 'package:tenet_pg_portal/core/models/user.dart';
import 'package:tenet_pg_portal/core/network/api_client.dart';
import 'package:tenet_pg_portal/core/storage/token_storage.dart';
import 'package:tenet_pg_portal/features/auth/providers/auth_provider.dart';
import 'package:tenet_pg_portal/features/guardian/data/guardian_repository.dart';
import 'package:tenet_pg_portal/features/guardian/presentation/ward_screen.dart';
import 'package:tenet_pg_portal/features/shared/models/portal_alert.dart';
import 'package:tenet_pg_portal/features/shared/providers/portal_alert_stream_provider.dart';
import 'package:tenet_pg_portal/features/tenant/data/tenant_repository.dart';
import 'package:tenet_pg_portal/features/tenant/presentation/home_screen.dart';

class MockTokenStorage extends Mock implements TokenStorage {}

class MockTenantRepository extends Mock implements TenantRepository {}

class MockGuardianRepository extends Mock implements GuardianRepository {}

class FakeAuthNotifier extends StateNotifier<AuthState> implements AuthNotifier {
  FakeAuthNotifier(super.initialState);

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

class FakeAppFeaturesNotifier extends StateNotifier<AsyncValue<AppFeatures>>
    implements AppFeaturesNotifier {
  FakeAppFeaturesNotifier(AppFeatures features)
      : super(AsyncValue.data(features));

  @override
  Future<void> load() async {}
}

class FakePortalAlertStreamNotifier extends PortalAlertStreamNotifier {
  FakePortalAlertStreamNotifier({
    required super.api,
    required super.user,
    PortalAlertState? initialState,
  }) : super(autoStart: false) {
    if (initialState != null) {
      state = initialState;
    }
  }

  @override
  Future<void> refresh() async {}
}

void main() {
  late MockTokenStorage mockStorage;
  late ApiClient apiClient;

  setUp(() {
    mockStorage = MockTokenStorage();
    when(() => mockStorage.readAccessToken()).thenAnswer((_) async => 'token');
    apiClient = ApiClient(storage: mockStorage);
  });

  group('PortalAlertStreamNotifier SSE frame processing', () {
    test('handles connected event and notification_created payload', () {
      const tenantUser = AppUser(
        id: 'u-tenant-1',
        name: 'Aarav',
        email: 'aarav@test.com',
        phone: '+919876543210',
        role: AppRole.tenant,
        isActive: true,
        tenantId: 't-1',
      );
      final notifier = PortalAlertStreamNotifier(
        api: apiClient,
        user: tenantUser,
        autoStart: false,
      );

      notifier.processSseLine('event: connected');
      notifier.processSseLine('data: {"message":"Portal SSE connection established"}');
      notifier.processSseLine('');

      expect(notifier.state.status, PortalStreamStatus.live);
      expect(notifier.state.unreadCount, 0);

      final payload = jsonEncode({
        'id': 'notif-emg-1',
        'title': 'Water Supply Maintenance',
        'body': 'Floor 2 tank cleaning today 2:00 PM - 4:00 PM',
        'type': 'emergency',
        'sentAt': '2026-12-10T10:00:00Z',
      });
      notifier.processSseLine('event: notification_created');
      notifier.processSseLine('data: $payload');
      notifier.processSseLine('');

      expect(notifier.state.unreadCount, 1);
      expect(notifier.state.visibleAlerts.length, 1);
      expect(notifier.state.visibleAlerts.first.category, 'emergency');
      expect(notifier.state.visibleAlerts.first.title, 'Water Supply Maintenance');

      notifier.dismissAlert(notifier.state.visibleAlerts.first.id);
      expect(notifier.state.visibleAlerts, isEmpty);

      notifier.dispose();
    });
  });

  group('TenantHomeScreen & GuardianWardScreen proactive alert banners', () {
    testWidgets('TenantHomeScreen renders live chip, badged bell, and dismissible banners above chips',
        (tester) async {
      final mockRepo = MockTenantRepository();
      when(() => mockRepo.myInvoices()).thenAnswer((_) async => [
            {
              '_id': 'inv-1',
              'invoiceNumber': 'INV-202611-001',
              'month': '2026-11',
              'totalAmount': 8500,
              'status': 'overdue',
            },
          ]);
      when(() => mockRepo.myComplaints()).thenAnswer((_) async => []);
      when(() => mockRepo.tenantProfile('t-1')).thenAnswer((_) async => {
            'room': {'roomNumber': '204'},
            'bedId': 'B',
          });

      const tenantUser = AppUser(
        id: 'u-tenant-1',
        name: 'Aarav',
        email: 'aarav@test.com',
        phone: '+919876543210',
        role: AppRole.tenant,
        isActive: true,
        tenantId: 't-1',
      );

      final router = GoRouter(
        initialLocation: '/tenant',
        routes: [
          GoRoute(
            path: '/tenant',
            builder: (_, __) => const TenantHomeScreen(),
          ),
          GoRoute(
            path: '/tenant/notifications',
            builder: (_, __) => const Scaffold(body: Text('Tenant Notifications')),
          ),
          GoRoute(
            path: '/tenant/invoices/:id',
            builder: (_, __) => const Scaffold(body: Text('Invoice Detail')),
          ),
        ],
      );

      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            authProvider.overrideWith(
              (_) => FakeAuthNotifier(
                const AuthState(user: tenantUser, isLoading: false),
              ),
            ),
            appFeaturesProvider.overrideWith(
              (_) => FakeAppFeaturesNotifier(const AppFeatures()),
            ),
            tenantRepositoryProvider.overrideWithValue(mockRepo),
            portalAlertStreamProvider.overrideWith(
              (_) => FakePortalAlertStreamNotifier(
                api: apiClient,
                user: tenantUser,
                initialState: const PortalAlertState(
                  status: PortalStreamStatus.live,
                  unreadCount: 3,
                  alerts: [
                    PortalAlert(
                      id: 'emergency:n1',
                      category: 'emergency',
                      severity: 'critical',
                      priority: 1,
                      title: 'Water Supply Maintenance',
                      body: 'Floor 2 tank cleaning today 2:00 PM - 4:00 PM',
                      actionLabel: 'View',
                      targetRoute: '/tenant/notifications',
                      notificationId: 'n1',
                      createdAt: '2026-12-10T10:00:00Z',
                    ),
                    PortalAlert(
                      id: 'overdue_invoice:inv-1',
                      category: 'overdue_invoice',
                      severity: 'warning',
                      priority: 2,
                      title: 'Rent Overdue · INR 8,500',
                      body: 'Invoice INV-202611-001 was due 3 days ago',
                      actionLabel: 'Pay now',
                      targetRoute: '/tenant/invoices/inv-1',
                      createdAt: '2026-12-07T10:00:00Z',
                    ),
                  ],
                ),
              ),
            ),
          ],
          child: MaterialApp.router(routerConfig: router),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('Live'), findsOneWidget);
      expect(find.text('3'), findsOneWidget);
      expect(find.text('URGENT'), findsOneWidget);
      expect(find.text('Water Supply Maintenance'), findsOneWidget);
      expect(find.text('Rent Overdue · INR 8,500'), findsOneWidget);
      expect(find.text('Pay now'), findsOneWidget);

      // Verify banner appears above ActionChip grid
      final bannerTop = tester.getTopLeft(find.text('Water Supply Maintenance')).dy;
      final chipTop = tester.getTopLeft(find.widgetWithText(ActionChip, 'Invoices')).dy;
      expect(bannerTop, lessThan(chipTop));

      // Dismiss the first banner
      await tester.tap(find.byTooltip('Dismiss alert').first);
      await tester.pumpAndSettle();
      expect(find.text('Water Supply Maintenance'), findsNothing);
      expect(find.text('Rent Overdue · INR 8,500'), findsOneWidget);
    });

    testWidgets('GuardianWardScreen renders badged bell, navigates to /guardian/notifications, and shows banners',
        (tester) async {
      final mockRepo = MockGuardianRepository();
      when(() => mockRepo.ward()).thenAnswer((_) async => {
            'relation': 'mother',
            'phone': '+919876543211',
            'tenant': {
              'isActive': true,
              'bedId': 'A',
              'user': {'name': 'Riya Sharma', 'phone': '+919876543210'},
              'room': {
                'roomNumber': '101',
                'floor': {'label': 'Floor 1'},
              },
            },
            'duesSummary': {
              'isClear': false,
              'totalDue': 8000,
              'unpaidCount': 1,
            },
          });

      const guardianUser = AppUser(
        id: 'u-guardian-1',
        name: 'Meera Sharma',
        email: 'meera@test.com',
        phone: '+919876543211',
        role: AppRole.guardian,
        isActive: true,
      );

      final router = GoRouter(
        initialLocation: '/guardian',
        routes: [
          GoRoute(
            path: '/guardian',
            builder: (_, __) => const GuardianWardScreen(),
          ),
          GoRoute(
            path: '/guardian/notifications',
            builder: (_, __) =>
                const Scaffold(body: Text('Guardian Notifications Inbox')),
          ),
          GoRoute(
            path: '/guardian/attendance',
            builder: (_, __) => const Scaffold(body: Text('Ward Attendance')),
          ),
        ],
      );

      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            authProvider.overrideWith(
              (_) => FakeAuthNotifier(
                const AuthState(user: guardianUser, isLoading: false),
              ),
            ),
            guardianRepositoryProvider.overrideWithValue(mockRepo),
            portalAlertStreamProvider.overrideWith(
              (_) => FakePortalAlertStreamNotifier(
                api: apiClient,
                user: guardianUser,
                initialState: const PortalAlertState(
                  status: PortalStreamStatus.live,
                  unreadCount: 2,
                  alerts: [
                    PortalAlert(
                      id: 'attendance_anomaly:att-1',
                      category: 'attendance_anomaly',
                      severity: 'critical',
                      priority: 2,
                      title: 'Ward Not Returned',
                      body: 'Ward was marked not returned on 2026-12-10',
                      actionLabel: 'View',
                      targetRoute: '/guardian/attendance',
                      createdAt: '2026-12-10T10:00:00Z',
                    ),
                    PortalAlert(
                      id: 'ward_dues:t-1',
                      category: 'ward_dues',
                      severity: 'warning',
                      priority: 2,
                      title: 'Ward Dues Overdue · INR 8,000',
                      body: '1 overdue invoice pending settlement.',
                      actionLabel: 'Details',
                      targetRoute: '/guardian',
                      createdAt: '2026-12-08T10:00:00Z',
                    ),
                  ],
                ),
              ),
            ),
          ],
          child: MaterialApp.router(routerConfig: router),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('Live'), findsOneWidget);
      expect(find.text('2'), findsOneWidget);
      expect(find.text('Ward Not Returned'), findsOneWidget);
      expect(find.text('Ward Dues Overdue · INR 8,000'), findsOneWidget);

      // Tap notification bell and verify navigation to /guardian/notifications
      await tester.tap(find.byTooltip('Notifications'));
      await tester.pumpAndSettle();
      expect(find.text('Guardian Notifications Inbox'), findsOneWidget);
    });
  });
}
