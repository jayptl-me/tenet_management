import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mocktail/mocktail.dart';
import 'package:tenet_pg_portal/core/models/user.dart';
import 'package:tenet_pg_portal/core/network/api_exception.dart';
import 'package:tenet_pg_portal/features/auth/providers/auth_provider.dart';
import 'package:tenet_pg_portal/features/shared/widgets/portal_widgets.dart';
import 'package:tenet_pg_portal/features/tenant/data/tenant_repository.dart';
import 'package:tenet_pg_portal/features/tenant/presentation/washing_machines_screen.dart';

class MockTenantRepository extends Mock implements TenantRepository {}

class FakeAuthNotifier extends StateNotifier<AuthState>
    implements AuthNotifier {
  FakeAuthNotifier(
    super.initialState, {
    this.healedTenantId,
  });

  final String? healedTenantId;
  int ensureTenantIdCalls = 0;

  @override
  Future<void> restore() async {}

  @override
  Future<void> login(String email, String password) async {}

  @override
  Future<void> refreshUser() async {}

  @override
  Future<String?> ensureTenantId() async {
    ensureTenantIdCalls++;
    final existing = state.user?.tenantId;
    if (existing != null && existing.isNotEmpty) return existing;
    if (healedTenantId != null && state.user != null) {
      final u = state.user!;
      state = AuthState(
        user: AppUser(
          id: u.id,
          name: u.name,
          email: u.email,
          phone: u.phone,
          role: u.role,
          isActive: u.isActive,
          tenantId: healedTenantId,
        ),
        isLoading: false,
      );
    }
    return healedTenantId;
  }

  @override
  Future<void> logout() async {}
}

void main() {
  late MockTenantRepository mockRepo;
  late DateTime fakeNow;

  setUp(() {
    mockRepo = MockTenantRepository();
    fakeNow = DateTime(2026, 12, 10, 12, 0, 0);
  });

  Widget buildSubject({
    FakeAuthNotifier? authNotifier,
    String? tenantId = 'tenant-100',
  }) {
    final notifier = authNotifier ??
        FakeAuthNotifier(
          AuthState(
            user: AppUser(
              id: 'u-1',
              name: 'Test Tenant',
              email: 'tenant@pg.com',
              phone: '+919876543210',
              role: AppRole.tenant,
              isActive: true,
              tenantId: tenantId,
            ),
            isLoading: false,
          ),
        );

    return ProviderScope(
      overrides: [
        tenantRepositoryProvider.overrideWithValue(mockRepo),
        authProvider.overrideWith((ref) => notifier),
      ],
      child: MaterialApp(
        home: TenantWashingMachinesScreen(
          now: () => fakeNow,
        ),
      ),
    );
  }

  Future<void> advanceTime(WidgetTester tester, Duration duration) async {
    fakeNow = fakeNow.add(duration);
    await tester.pump(duration);
  }

  Map<String, dynamic> availableMachine({String id = 'm-1'}) => {
        '_id': id,
        'label': 'Washer 1',
        'machineNumber': 1,
        'status': 'available',
        'timerEndsAt': null,
        'currentUser': null,
      };

  Map<String, dynamic> activeMachine({
    String id = 'm-1',
    required DateTime timerEndsAt,
    String claimedById = 'tenant-100',
  }) =>
      {
        '_id': id,
        'label': 'Washer 1',
        'machineNumber': 1,
        'status': 'in_use',
        'timerEndsAt': timerEndsAt.toIso8601String(),
        'currentUser': {
          'id': claimedById,
          'name': 'Test Tenant',
          'room': '204',
        },
      };

  testWidgets(
    'idle machines start no countdown timer and issue zero auth/me calls',
    (tester) async {
      final authNotifier = FakeAuthNotifier(
        const AuthState(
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
        ),
      );

      when(() => mockRepo.myWashingMachines())
          .thenAnswer((_) async => [availableMachine()]);

      await tester.pumpWidget(buildSubject(authNotifier: authNotifier));
      await tester.pumpAndSettle();

      expect(find.text('Washer 1'), findsOneWidget);
      expect(find.text('Claim'), findsOneWidget);
      expect(find.byType(SkeletonList), findsNothing);

      // Advance 5 seconds: no countdown timer should be running and no reloads should occur.
      for (var i = 0; i < 5; i++) {
        await advanceTime(tester, const Duration(seconds: 1));
      }

      verify(() => mockRepo.myWashingMachines()).called(1);
      verifyNever(() => mockRepo.myAuthProfile());
      expect(authNotifier.ensureTenantIdCalls, 0);
    },
  );

  testWidgets(
    'falls back to authProvider.ensureTenantId when tenantId is missing',
    (tester) async {
      final authNotifier = FakeAuthNotifier(
        const AuthState(
          user: AppUser(
            id: 'u-1',
            name: 'Test Tenant',
            email: 'tenant@pg.com',
            phone: '+919876543210',
            role: AppRole.tenant,
            isActive: true,
            tenantId: null,
          ),
          isLoading: false,
        ),
        healedTenantId: 'tenant-200',
      );

      when(() => mockRepo.myWashingMachines()).thenAnswer(
        (_) async => [
          activeMachine(
            timerEndsAt: fakeNow.add(const Duration(minutes: 5)),
            claimedById: 'tenant-200',
          ),
        ],
      );

      await tester.pumpWidget(buildSubject(authNotifier: authNotifier));
      await tester.pump();
      await tester.pump();

      expect(authNotifier.ensureTenantIdCalls, 1);
      verifyNever(() => mockRepo.myAuthProfile());
      expect(find.text('Release'), findsOneWidget);
    },
  );

  testWidgets(
    'preserves myFloorId and floorWashingMachines fallback path',
    (tester) async {
      when(() => mockRepo.myWashingMachines()).thenAnswer((_) async => []);
      when(() => mockRepo.myFloorId('tenant-100'))
          .thenAnswer((_) async => 'floor-2');
      when(() => mockRepo.floorWashingMachines('floor-2')).thenAnswer(
        (_) async => {
          'floor': {'label': 'Second Floor', 'floorNumber': 2},
          'machines': [availableMachine()],
        },
      );

      await tester.pumpWidget(buildSubject());
      await tester.pumpAndSettle();

      expect(find.text('Washing Machines · Second Floor'), findsOneWidget);
      expect(find.text('Washer 1'), findsOneWidget);
      verify(() => mockRepo.myFloorId('tenant-100')).called(1);
      verify(() => mockRepo.floorWashingMachines('floor-2')).called(1);
      verifyNever(() => mockRepo.myAuthProfile());
    },
  );

  testWidgets(
    'expiry triggers a single guarded background refresh with no SkeletonList flash across a 5-second window',
    (tester) async {
      final expiryRefreshCompleter = Completer<List<Map<String, dynamic>>>();
      var totalRequests = 0;

      when(() => mockRepo.myWashingMachines()).thenAnswer((_) {
        totalRequests++;
        if (totalRequests == 1) {
          return Future.value([
            activeMachine(timerEndsAt: fakeNow.add(const Duration(seconds: 1))),
          ]);
        }
        return expiryRefreshCompleter.future;
      });

      await tester.pumpWidget(buildSubject());
      await tester.pump();
      await tester.pump();

      expect(totalRequests, 1);
      expect(find.text('Washer 1'), findsOneWidget);
      expect(find.byType(SkeletonList), findsNothing);

      // Advance 1s so timer expires and triggers a single background refresh.
      await advanceTime(tester, const Duration(seconds: 1));
      expect(totalRequests, 2);

      // While the background refresh is in flight, existing machines stay visible with no SkeletonList flash.
      expect(find.byType(SkeletonList), findsNothing);
      expect(find.text('Washer 1'), findsOneWidget);

      // Advance 2 more seconds while in flight: _inFlight guard and cancelled countdown prevent overlapping requests.
      await advanceTime(tester, const Duration(seconds: 1));
      await advanceTime(tester, const Duration(seconds: 1));
      expect(totalRequests, 2);

      // Complete the refresh with machine now available.
      expiryRefreshCompleter.complete([availableMachine()]);
      await tester.pump();
      await tester.pump();

      expect(find.text('Claim'), findsOneWidget);
      expect(find.byType(SkeletonList), findsNothing);

      // Advance remaining 3 seconds of the 5-second expired timer window: still only 1 post-expiry request.
      for (var i = 0; i < 3; i++) {
        await advanceTime(tester, const Duration(seconds: 1));
      }

      final postExpiryRequests = totalRequests - 1;
      expect(postExpiryRequests, 1);
      verifyNever(() => mockRepo.myAuthProfile());
    },
  );

  testWidgets(
    'schedules bounded backoff retries when expired timer persists (1 request across 5-second window)',
    (tester) async {
      final expiryTime = fakeNow.add(const Duration(seconds: 1));
      var totalRequests = 0;

      when(() => mockRepo.myWashingMachines()).thenAnswer((_) async {
        totalRequests++;
        return [activeMachine(timerEndsAt: expiryTime)];
      });

      await tester.pumpWidget(buildSubject());
      await tester.pump();
      await tester.pump();
      expect(totalRequests, 1);

      // Advance 1s: timer expires -> 1 background refresh fires.
      await advanceTime(tester, const Duration(seconds: 1));
      await tester.pump();
      expect(totalRequests, 2);

      // Across the 5-second expired timer window, only 1 post-expiry request is made (vs 10-25 previously).
      for (var i = 0; i < 5; i++) {
        await advanceTime(tester, const Duration(seconds: 1));
      }
      expect(totalRequests - 1, 1);

      // First backoff retry fires at 10s after expiry refresh completed.
      await advanceTime(tester, const Duration(seconds: 5));
      await tester.pump();
      expect(totalRequests, 3);

      // Second backoff retry fires after 20s.
      await advanceTime(tester, const Duration(seconds: 19));
      expect(totalRequests, 3);
      await advanceTime(tester, const Duration(seconds: 1));
      await tester.pump();
      expect(totalRequests, 4);

      // Third (final) backoff retry fires after 30s.
      await advanceTime(tester, const Duration(seconds: 29));
      expect(totalRequests, 4);
      await advanceTime(tester, const Duration(seconds: 1));
      await tester.pump();
      expect(totalRequests, 5);

      // Backoff is bounded: no further automatic retries after max attempts.
      await advanceTime(tester, const Duration(seconds: 60));
      await tester.pump();
      expect(totalRequests, 5);
    },
  );

  testWidgets(
    'schedules bounded backoff retry on background refresh failure and resets on claim',
    (tester) async {
      final expiryTime = fakeNow.add(const Duration(seconds: 1));
      var requestCount = 0;

      when(() => mockRepo.myWashingMachines()).thenAnswer((_) async {
        requestCount++;
        if (requestCount == 1) {
          return [activeMachine(timerEndsAt: expiryTime)];
        }
        if (requestCount == 2) {
          throw Exception('Network timeout');
        }
        return [availableMachine()];
      });
      when(() => mockRepo.myFloorId('tenant-100')).thenAnswer((_) async => null);
      when(() => mockRepo.claimWashingMachine('m-1')).thenAnswer((_) async {});

      await tester.pumpWidget(buildSubject());
      await tester.pump();
      await tester.pump();
      expect(requestCount, 1);

      // Expiry triggers background refresh #2 which fails; list remains visible without SkeletonList.
      await advanceTime(tester, const Duration(seconds: 1));
      await tester.pump();
      expect(requestCount, 2);
      expect(find.byType(SkeletonList), findsNothing);
      expect(find.text('Washer 1'), findsOneWidget);
      expect(find.byType(ErrorBanner), findsOneWidget);

      // No retry during first 5 seconds.
      for (var i = 0; i < 5; i++) {
        await advanceTime(tester, const Duration(seconds: 1));
      }
      expect(requestCount, 2);

      // Backoff retry fires at 10s and recovers.
      await advanceTime(tester, const Duration(seconds: 5));
      await tester.pump();
      expect(requestCount, 3);
      expect(find.text('Claim'), findsOneWidget);

      // Claiming machine triggers claim + background reload without flashing SkeletonList.
      await tester.tap(find.text('Claim'));
      await tester.pump();
      await tester.pump();

      verify(() => mockRepo.claimWashingMachine('m-1')).called(1);
      expect(requestCount, 4);
      expect(find.text('Machine claimed'), findsOneWidget);
      expect(find.byType(SkeletonList), findsNothing);
    },
  );

  testWidgets(
    'pull-to-refresh resets backoff and release flow updates state cleanly',
    (tester) async {
      final expiryTime = fakeNow.add(const Duration(seconds: 1));
      var requestCount = 0;

      when(() => mockRepo.myWashingMachines()).thenAnswer((_) async {
        requestCount++;
        if (requestCount <= 5) {
          return [activeMachine(timerEndsAt: expiryTime)];
        }
        return [availableMachine()];
      });
      when(() => mockRepo.releaseWashingMachine('m-1'))
          .thenAnswer((_) async {});

      await tester.pumpWidget(buildSubject());
      await tester.pump();
      await tester.pump();
      expect(requestCount, 1);

      // Exhaust expiry + all 3 bounded backoff retries (1 + 1 + 3 = 5 requests).
      await advanceTime(tester, const Duration(seconds: 1));
      await tester.pump();
      await advanceTime(tester, const Duration(seconds: 10));
      await tester.pump();
      await advanceTime(tester, const Duration(seconds: 20));
      await tester.pump();
      await advanceTime(tester, const Duration(seconds: 30));
      await tester.pump();
      expect(requestCount, 5);

      // Release machine resets backoff and reloads without SkeletonList flash.
      await tester.tap(find.text('Release'));
      await tester.pump();
      await tester.pump();

      verify(() => mockRepo.releaseWashingMachine('m-1')).called(1);
      expect(requestCount, 6);
      expect(find.text('Machine released'), findsOneWidget);
      expect(find.text('Claim'), findsOneWidget);
      expect(find.byType(SkeletonList), findsNothing);

      // Pull-to-refresh triggers reload without flashing SkeletonList.
      await tester.drag(find.text('Washer 1'), const Offset(0, 300));
      await tester.pump();
      await tester.pump(const Duration(seconds: 1));
      expect(requestCount, 7);
      expect(find.byType(SkeletonList), findsNothing);
    },
  );

  testWidgets(
    'disposing screen cancels active countdown and backoff retry timers cleanly',
    (tester) async {
      when(() => mockRepo.myWashingMachines()).thenAnswer(
        (_) async => [
          activeMachine(timerEndsAt: fakeNow.add(const Duration(seconds: 30))),
          activeMachine(
            id: 'm-2',
            timerEndsAt: fakeNow.subtract(const Duration(seconds: 5)),
          ),
        ],
      );

      await tester.pumpWidget(buildSubject());
      await tester.pump();
      await tester.pump();

      // Replace widget tree to trigger dispose while both timers are active.
      await tester.pumpWidget(const MaterialApp(home: SizedBox.shrink()));
      await tester.pumpAndSettle();

      // Advance past both countdown and retry intervals: no extra calls or errors.
      await advanceTime(tester, const Duration(seconds: 40));
      verify(() => mockRepo.myWashingMachines()).called(1);
    },
  );

  testWidgets(
    'renders FeatureDisabledWidget on FEATURE_DISABLED ApiException',
    (tester) async {
      when(() => mockRepo.myWashingMachines()).thenAnswer((_) async => []);
      when(() => mockRepo.myFloorId('tenant-100'))
          .thenAnswer((_) async => 'floor-1');
      when(() => mockRepo.floorWashingMachines('floor-1')).thenThrow(
        ApiException(
          message: 'Washing machines disabled',
          code: 'FEATURE_DISABLED',
          statusCode: 403,
        ),
      );

      await tester.pumpWidget(buildSubject());
      await tester.pumpAndSettle();

      expect(find.byType(FeatureDisabledWidget), findsOneWidget);

      // Advance 30s to ensure no background retries are scheduled.
      await advanceTime(tester, const Duration(seconds: 30));
      verify(() => mockRepo.floorWashingMachines('floor-1')).called(1);
    },
  );
}
