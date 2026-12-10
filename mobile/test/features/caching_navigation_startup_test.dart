import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:tenet_pg_portal/app.dart';
import 'package:tenet_pg_portal/core/config/app_features.dart';
import 'package:tenet_pg_portal/core/models/user.dart';
import 'package:tenet_pg_portal/core/network/api_client.dart';
import 'package:tenet_pg_portal/core/router/app_router.dart';
import 'package:tenet_pg_portal/core/storage/token_storage.dart';
import 'package:tenet_pg_portal/features/auth/data/auth_repository.dart';
import 'package:tenet_pg_portal/features/auth/providers/auth_provider.dart';
import 'package:tenet_pg_portal/features/guardian/data/guardian_repository.dart';
import 'package:tenet_pg_portal/features/guardian/providers/guardian_providers.dart';
import 'package:tenet_pg_portal/features/tenant/data/tenant_repository.dart';
import 'package:tenet_pg_portal/features/tenant/presentation/tenant_shell.dart';
import 'package:tenet_pg_portal/features/tenant/providers/tenant_providers.dart';
import 'package:tenet_pg_portal/features/visitor/data/visitor_repository.dart';
import 'package:tenet_pg_portal/features/visitor/presentation/visitor_shell.dart';
import 'package:tenet_pg_portal/features/visitor/providers/visitor_providers.dart';

class _StubAppFeaturesNotifier extends StateNotifier<AsyncValue<AppFeatures>>
    implements AppFeaturesNotifier {
  _StubAppFeaturesNotifier({this.onLoad})
      : super(const AsyncValue.data(AppFeatures())) {
    onLoad?.call();
  }

  final VoidCallback? onLoad;

  @override
  Future<void> load() async {
    onLoad?.call();
  }
}

class _StubAuthNotifier extends StateNotifier<AuthState>
    implements AuthNotifier {
  _StubAuthNotifier(super.initialState);

  @override
  Future<void> restore() async {}

  @override
  Future<void> login(String email, String password) async {}

  @override
  Future<void> refreshUser() async {}

  @override
  Future<String?> ensureTenantId() async => state.user?.tenantId;

  @override
  Future<void> logout() async {
    state = const AuthState(isLoading: false);
  }
}

class _CountingTenantRepository extends TenantRepository {
  _CountingTenantRepository()
      : super(ApiClient(storage: TokenStorage()));

  int myAuthProfileCalls = 0;
  int tenantProfileCalls = 0;
  int myInvoicesCalls = 0;
  int myComplaintsCalls = 0;
  int unreadCountCalls = 0;
  int myRoomDetailsCalls = 0;
  bool lastMyRoomDetailsHadCachedProfile = false;
  int floorServicesCalls = 0;
  int noticesCalls = 0;
  Completer<List<Map<String, dynamic>>>? nextInvoicesCompleter;

  @override
  Future<Map<String, dynamic>?> myAuthProfile() async {
    myAuthProfileCalls++;
    return {'_id': 'user-1', 'tenantId': 'tenant-1'};
  }

  @override
  Future<Map<String, dynamic>?> tenantProfile(String tenantId) async {
    tenantProfileCalls++;
    return {
      '_id': tenantId,
      'fullName': 'Test Tenant',
      'phone': '9999999999',
      'email': 'tenant@example.com',
      'monthlyRent': 12000,
      'room': {
        '_id': 'room-101',
        'roomNumber': '101',
        'floor': {'_id': 'floor-1', 'name': 'First Floor'},
      },
      'bed': {'bedNumber': 'A'},
    };
  }

  @override
  Future<List<Map<String, dynamic>>> myInvoices() async {
    myInvoicesCalls++;
    if (nextInvoicesCompleter != null) {
      final c = nextInvoicesCompleter!;
      nextInvoicesCompleter = null;
      return c.future;
    }
    return [
      {
        '_id': 'inv-1',
        'invoiceNumber': 'INV-001',
        'month': '2026-04',
        'totalAmount': 12000,
        'paidAmount': 0,
        'status': 'pending',
      },
    ];
  }

  @override
  Future<List<Map<String, dynamic>>> myComplaints() async {
    myComplaintsCalls++;
    return [
      {
        '_id': 'cmp-1',
        'title': 'WiFi issue',
        'status': 'open',
      },
    ];
  }

  @override
  Future<int> unreadNotificationCount() async {
    unreadCountCalls++;
    return 2;
  }

  @override
  Future<Map<String, dynamic>?> myRoomDetails([
    String? tenantId,
    Map<String, dynamic>? cachedProfile,
  ]) async {
    myRoomDetailsCalls++;
    lastMyRoomDetailsHadCachedProfile = cachedProfile != null;
    return {
      '_id': 'room-101',
      'roomNumber': '101',
      'floor': {'_id': 'floor-1', 'name': 'First Floor'},
      'beds': [
        {'bedNumber': 'A', 'status': 'occupied'},
      ],
    };
  }

  @override
  Future<List<Map<String, dynamic>>> floorServices(String floorId) async {
    floorServicesCalls++;
    return [
      {
        '_id': 'svc-1',
        'name': 'Housekeeping',
        'serviceType': 'cleaning',
        'schedule': 'Daily 10 AM',
      },
    ];
  }

  @override
  Future<List<Map<String, dynamic>>> notices() async {
    noticesCalls++;
    return [
      {
        '_id': 'not-1',
        'title': 'Water maintenance',
        'body': 'Scheduled at 2 PM',
      },
    ];
  }
}

class _CountingVisitorRepository extends VisitorRepository {
  _CountingVisitorRepository()
      : super(ApiClient(storage: TokenStorage()));

  int myVisitorsCalls = 0;

  @override
  Future<List<Map<String, dynamic>>> myVisitors() async {
    myVisitorsCalls++;
    return [
      {
        '_id': 'vis-1',
        'visitorName': 'Rohan Verma',
        'status': 'approved',
        'purpose': 'Family visit',
      },
    ];
  }
}

class _CountingGuardianRepository extends GuardianRepository {
  _CountingGuardianRepository()
      : super(ApiClient(storage: TokenStorage()));

  int wardCalls = 0;

  @override
  Future<Map<String, dynamic>?> ward() async {
    wardCalls++;
    return {
      '_id': 'ward-1',
      'fullName': 'Aarav Patel',
      'status': 'active',
    };
  }
}

class _FakeAuthRepository extends AuthRepository {
  _FakeAuthRepository({
    this.restoreCompleter,
    this.onRestoreStarted,
  }) : super(
          api: ApiClient(storage: TokenStorage()),
          storage: TokenStorage(),
        );

  final Completer<AuthSession?>? restoreCompleter;
  final VoidCallback? onRestoreStarted;

  @override
  Future<AuthSession?> restoreSession() async {
    onRestoreStarted?.call();
    if (restoreCompleter != null) {
      return restoreCompleter!.future;
    }
    return null;
  }

  @override
  Future<void> logout() async {}
}

void main() {
  group('TenantRepository ID extraction helpers', () {
    test('extractFloorId and extractRoomId handle populated maps and string IDs',
        () {
      expect(
        TenantRepository.extractFloorId({
          'room': {
            '_id': 'room-1',
            'floor': {'_id': 'floor-42', 'name': 'Second Floor'},
          },
        }),
        'floor-42',
      );
      expect(
        TenantRepository.extractFloorId({
          'room': {'_id': 'room-1', 'floor': 'floor-99'},
        }),
        'floor-99',
      );
      expect(
        TenantRepository.extractFloorId({
          'room': {
            '_id': 'room-1',
            'floor': {'id': 'floor-alt'},
          },
        }),
        'floor-alt',
      );
      expect(
        TenantRepository.extractRoomId({
          'room': {'_id': 'room-77'},
        }),
        'room-77',
      );
      expect(
        TenantRepository.extractRoomId({'roomId': 'room-88'}),
        'room-88',
      );
    });
  });

  group('Tenant shell preservation, cache reuse, and waterfall removal', () {
    testWidgets(
      'Pushing tenant detail routes keeps TenantShell mounted, reuses cache on pop, and eliminates services/room waterfalls',
      (tester) async {
        final tenantRepo = _CountingTenantRepository();
        const tenantUser = AppUser(
          id: 'user-1',
          name: 'Test Tenant',
          email: 'tenant@example.com',
          phone: '9999999999',
          role: AppRole.tenant,
          isActive: true,
          tenantId: 'tenant-1',
        );

        await tester.pumpWidget(
          ProviderScope(
            overrides: [
              authProvider.overrideWith(
                (_) => _StubAuthNotifier(
                  const AuthState(user: tenantUser, isLoading: false),
                ),
              ),
              appFeaturesProvider
                  .overrideWith((_) => _StubAppFeaturesNotifier()),
              tenantRepositoryProvider.overrideWithValue(tenantRepo),
            ],
            child: const TenetPortalApp(),
          ),
        );
        await tester.pumpAndSettle();

        // Home screen fetched each resource once.
        expect(find.byType(TenantShell), findsOneWidget);
        expect(tenantRepo.myInvoicesCalls, 1);
        expect(tenantRepo.myComplaintsCalls, 1);
        expect(tenantRepo.unreadCountCalls, 1);
        expect(tenantRepo.tenantProfileCalls, 1);
        expect(tenantRepo.myAuthProfileCalls, 0);

        // Navigate to Services from More tab via context.push.
        final navBar = find.byType(NavigationBar);
        await tester.tap(
          find.descendant(of: navBar, matching: find.text('More')),
        );
        await tester.pumpAndSettle();
        await tester.tap(find.text('Services & Amenities'));
        await tester.pumpAndSettle();

        // Services loaded floorServices directly from cached profile.room.floor
        // with zero myAuthProfile() and zero myRoomDetails() calls.
        expect(find.text('Cleaning'), findsOneWidget);
        expect(tenantRepo.floorServicesCalls, 1);
        expect(tenantRepo.myAuthProfileCalls, 0);
        expect(tenantRepo.myRoomDetailsCalls, 0);
        expect(tenantRepo.tenantProfileCalls, 1);

        // TenantShell remains mounted underneath the pushed route.
        expect(
          find.byType(TenantShell, skipOffstage: false),
          findsOneWidget,
        );

        // Pop back to More -> switch back to Home.
        await tester.pageBack();
        await tester.pumpAndSettle();
        await tester.tap(
          find.descendant(of: navBar, matching: find.text('Home')),
        );
        await tester.pumpAndSettle();

        // Zero redundant Home fetches after pop.
        expect(tenantRepo.myInvoicesCalls, 1);
        expect(tenantRepo.myComplaintsCalls, 1);
        expect(tenantRepo.unreadCountCalls, 1);
        expect(tenantRepo.tenantProfileCalls, 1);

        // Open My Room from More -> reuses cached profile, calls myRoomDetails once.
        await tester.tap(
          find.descendant(of: navBar, matching: find.text('More')),
        );
        await tester.pumpAndSettle();
        await tester.tap(find.text('My Room & Roommates'));
        await tester.pumpAndSettle();

        expect(tenantRepo.myRoomDetailsCalls, 1);
        expect(tenantRepo.lastMyRoomDetailsHadCachedProfile, isTrue);
        expect(tenantRepo.tenantProfileCalls, 1);
        expect(tenantRepo.myAuthProfileCalls, 0);

        // Pop and re-open My Room -> served from Riverpod cache (still 1 call).
        await tester.pageBack();
        await tester.pumpAndSettle();
        await tester.tap(find.text('My Room & Roommates'));
        await tester.pumpAndSettle();

        expect(tenantRepo.myRoomDetailsCalls, 1);
        expect(tenantRepo.tenantProfileCalls, 1);
      },
    );
  });

  group('VisitorShell StatefulShellRoute tab preservation', () {
    testWidgets(
      'Switching visitor tabs preserves form state and does not refetch myVisitors',
      (tester) async {
        final visitorRepo = _CountingVisitorRepository();
        const visitorUser = AppUser(
          id: 'user-v1',
          name: 'Test Visitor Host',
          email: 'visitor@example.com',
          phone: '9999999999',
          role: AppRole.tenant,
          isActive: true,
          tenantId: 'tenant-1',
        );
        final tenantRepo = _CountingTenantRepository();
        final container = ProviderContainer(
          overrides: [
            authProvider.overrideWith(
              (_) => _StubAuthNotifier(
                const AuthState(user: visitorUser, isLoading: false),
              ),
            ),
            appFeaturesProvider
                .overrideWith((_) => _StubAppFeaturesNotifier()),
            tenantRepositoryProvider.overrideWithValue(tenantRepo),
            visitorRepositoryProvider.overrideWithValue(visitorRepo),
          ],
        );
        addTearDown(container.dispose);

        await tester.pumpWidget(
          UncontrolledProviderScope(
            container: container,
            child: const TenetPortalApp(),
          ),
        );
        await tester.pumpAndSettle();

        container.read(goRouterProvider).go('/visitor');
        await tester.pumpAndSettle();

        expect(find.byType(VisitorShell), findsOneWidget);
        expect(find.text('Rohan Verma'), findsOneWidget);
        expect(visitorRepo.myVisitorsCalls, 1);

        // Switch to Register tab and enter text.
        await tester.tap(find.text('Register'));
        await tester.pumpAndSettle();
        final textFields = find.byType(TextFormField);
        expect(textFields, findsWidgets);
        await tester.enterText(textFields.first, 'Preserved Visitor Name');
        await tester.pump();

        // Switch to Status tab, then back to My visitors, then back to Register.
        await tester.tap(find.text('Status'));
        await tester.pumpAndSettle();
        await tester.tap(find.text('My visitors'));
        await tester.pumpAndSettle();

        // Home served from cache without refetching.
        expect(visitorRepo.myVisitorsCalls, 1);

        await tester.tap(find.text('Register'));
        await tester.pumpAndSettle();

        // Form text in Register tab was preserved by indexedStack.
        expect(find.text('Preserved Visitor Name'), findsOneWidget);
      },
    );
  });

  group('Parallel cold start', () {
    testWidgets(
      'TenetPortalApp triggers appFeaturesProvider concurrently while AuthNotifier.restore is pending',
      (tester) async {
        final authCompleter = Completer<AuthSession?>();
        var authRestoreStarted = false;
        var appFeaturesLoadStarted = false;

        final fakeAuthRepo = _FakeAuthRepository(
          restoreCompleter: authCompleter,
          onRestoreStarted: () => authRestoreStarted = true,
        );

        await tester.pumpWidget(
          ProviderScope(
            overrides: [
              authRepositoryProvider.overrideWithValue(fakeAuthRepo),
              appFeaturesProvider.overrideWith(
                (_) => _StubAppFeaturesNotifier(
                  onLoad: () => appFeaturesLoadStarted = true,
                ),
              ),
            ],
            child: const TenetPortalApp(),
          ),
        );
        await tester.pump();

        // Both auth restore and app-config load are in flight concurrently
        // before auth finishes resolving.
        expect(authRestoreStarted, isTrue);
        expect(appFeaturesLoadStarted, isTrue);
        expect(authCompleter.isCompleted, isFalse);

        // Cleanly complete pending future before test ends.
        authCompleter.complete(null);
        await tester.pumpAndSettle();
      },
    );
  });

  group('Logout cache invalidation and stale-while-revalidate', () {
    test('AuthNotifier.logout invalidates all cached domain providers',
        () async {
      final tenantRepo = _CountingTenantRepository();
      final visitorRepo = _CountingVisitorRepository();
      final guardianRepo = _CountingGuardianRepository();
      final fakeAuthRepo = _FakeAuthRepository();

      final container = ProviderContainer(
        overrides: [
          authRepositoryProvider.overrideWithValue(fakeAuthRepo),
          tenantRepositoryProvider.overrideWithValue(tenantRepo),
          visitorRepositoryProvider.overrideWithValue(visitorRepo),
          guardianRepositoryProvider.overrideWithValue(guardianRepo),
        ],
      );
      addTearDown(container.dispose);

      // Populate caches.
      await container.read(tenantInvoicesProvider.future);
      await container.read(myVisitorsProvider.future);
      await container.read(guardianWardProvider.future);

      expect(tenantRepo.myInvoicesCalls, 1);
      expect(visitorRepo.myVisitorsCalls, 1);
      expect(guardianRepo.wardCalls, 1);

      // Re-reading returns cached values without additional network calls.
      await container.read(tenantInvoicesProvider.future);
      await container.read(myVisitorsProvider.future);
      await container.read(guardianWardProvider.future);

      expect(tenantRepo.myInvoicesCalls, 1);
      expect(visitorRepo.myVisitorsCalls, 1);
      expect(guardianRepo.wardCalls, 1);

      // Logout clears all cached session providers.
      await container.read(authProvider.notifier).logout();

      // Next reads trigger fresh fetches.
      await container.read(tenantInvoicesProvider.future);
      await container.read(myVisitorsProvider.future);
      await container.read(guardianWardProvider.future);

      expect(tenantRepo.myInvoicesCalls, 2);
      expect(visitorRepo.myVisitorsCalls, 2);
      expect(guardianRepo.wardCalls, 2);
    });

    test('AsyncNotifier.refresh preserves stale data while revalidating',
        () async {
      final tenantRepo = _CountingTenantRepository();
      final container = ProviderContainer(
        overrides: [
          tenantRepositoryProvider.overrideWithValue(tenantRepo),
        ],
      );
      addTearDown(container.dispose);

      final initial = await container.read(tenantInvoicesProvider.future);
      expect(initial.length, 1);

      final completer = Completer<List<Map<String, dynamic>>>();
      tenantRepo.nextInvoicesCompleter = completer;

      final refreshFuture =
          container.read(tenantInvoicesProvider.notifier).refresh();

      final midState = container.read(tenantInvoicesProvider);
      expect(midState.isLoading, isTrue);
      expect(midState.hasValue, isTrue);
      expect(midState.value?.length, 1);

      completer.complete([
        {'_id': 'inv-1', 'invoiceNumber': 'INV-001'},
        {'_id': 'inv-2', 'invoiceNumber': 'INV-002'},
      ]);
      await refreshFuture;

      final finalState = container.read(tenantInvoicesProvider);
      expect(finalState.isLoading, isFalse);
      expect(finalState.value?.length, 2);
    });
  });
}
