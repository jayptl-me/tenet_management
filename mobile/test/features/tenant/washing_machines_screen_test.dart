import 'dart:async';
import 'dart:ui' as ui;

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:mocktail/mocktail.dart';
import 'package:tenet_pg_portal/core/models/user.dart';
import 'package:tenet_pg_portal/core/network/api_exception.dart';
import 'package:tenet_pg_portal/features/auth/providers/auth_provider.dart';
import 'package:tenet_pg_portal/features/shared/widgets/portal_widgets.dart';
import 'package:tenet_pg_portal/features/tenant/data/tenant_repository.dart';
import 'package:tenet_pg_portal/features/tenant/presentation/washing_machines_screen.dart';

class MockTenantRepository extends Mock implements TenantRepository {}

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

Future<void> pumpWashingMachinesScreen(
  WidgetTester tester,
  MockTenantRepository repo, {
  DateTime Function()? now,
}) async {
  await tester.pumpWidget(ProviderScope(
    overrides: [
      tenantRepositoryProvider.overrideWithValue(repo),
      authProvider.overrideWith((ref) => AuthNotifierMock(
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
          )),
    ],
    child: MaterialApp(home: TenantWashingMachinesScreen(now: now)),
  ));
  await tester.pump();
  await tester.pump(const Duration(milliseconds: 50));
}

void main() {
  testWidgets(
    'an unchanged expired timer triggers at most one silent reload without flashing SkeletonList',
    (tester) async {
      final repo = MockTenantRepository();
      final fixedNow = DateTime.utc(2026, 12, 10, 5, 0, 0);
      final expiredAt = fixedNow.subtract(const Duration(minutes: 5));
      var loadCount = 0;
      Completer<List<Map<String, dynamic>>>? secondLoadCompleter;

      final expiredMachines = [
        {
          '_id': 'm-expired',
          'machineNumber': '1',
          'floorLabel': 'Floor 2',
          'status': 'in_use',
          'timerDuration': 45,
          'timerEndsAt': expiredAt.toIso8601String(),
          'currentUser': {'id': 'tenant-204', 'room': '204'},
        },
      ];

      when(() => repo.myAuthProfile())
          .thenAnswer((_) async => {'tenantId': 'tenant-100'});
      when(() => repo.myWashingMachines()).thenAnswer((_) {
        loadCount++;
        if (loadCount == 2) {
          secondLoadCompleter = Completer<List<Map<String, dynamic>>>();
          return secondLoadCompleter!.future;
        }
        return Future.value(expiredMachines);
      });

      await pumpWashingMachinesScreen(tester, repo, now: () => fixedNow);
      expect(loadCount, 1);
      expect(find.text('Machine 1'), findsOneWidget);
      expect(find.byType(SkeletonList), findsNothing);

      // Advance 1 second so the expired timer fires a single silent reload.
      await tester.pump(const Duration(seconds: 1));
      expect(loadCount, 2);
      expect(find.byType(SkeletonList), findsNothing);
      expect(find.text('Machine 1'), findsOneWidget);

      // While the silent reload is in flight, another second must not start a 3rd load.
      await tester.pump(const Duration(seconds: 1));
      expect(loadCount, 2);

      // Complete the silent reload with the same unchanged expired timer.
      secondLoadCompleter!.complete(expiredMachines);
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 50));

      // Advancing several more seconds must NOT re-trigger reloads.
      await tester.pump(const Duration(seconds: 1));
      await tester.pump(const Duration(seconds: 1));
      await tester.pump(const Duration(seconds: 1));
      expect(loadCount, 2);
      expect(find.byType(SkeletonList), findsNothing);
      expect(find.text('Machine 1'), findsOneWidget);
    },
  );

  testWidgets(
    'a new timerEndsAt on the same machine clears its tracked expiry key and refreshes once when it expires',
    (tester) async {
      final repo = MockTenantRepository();
      var currentNow = DateTime.utc(2026, 12, 10, 5, 0, 0);
      final firstEnd = currentNow.subtract(const Duration(seconds: 5));
      final secondEnd = currentNow.add(const Duration(seconds: 2));
      var loadCount = 0;

      when(() => repo.myAuthProfile())
          .thenAnswer((_) async => {'tenantId': 'tenant-100'});
      when(() => repo.myWashingMachines()).thenAnswer((_) async {
        loadCount++;
        if (loadCount == 1) {
          return [
            {
              '_id': 'm-1',
              'machineNumber': '1',
              'floorLabel': 'Floor 2',
              'status': 'in_use',
              'timerDuration': 45,
              'timerEndsAt': firstEnd.toIso8601String(),
              'currentUser': {'id': 'tenant-204', 'room': '204'},
            },
          ];
        }
        return [
          {
            '_id': 'm-1',
            'machineNumber': '1',
            'floorLabel': 'Floor 2',
            'status': 'in_use',
            'timerDuration': 45,
            'timerEndsAt': secondEnd.toIso8601String(),
            'currentUser': {'id': 'tenant-204', 'room': '204'},
          },
        ];
      });

      await pumpWashingMachinesScreen(tester, repo, now: () => currentNow);
      expect(loadCount, 1);

      // First expired timer triggers silent reload #2, which returns secondEnd (future).
      await tester.pump(const Duration(seconds: 1));
      await tester.pump(const Duration(milliseconds: 50));
      expect(loadCount, 2);

      // Advance clock past secondEnd; because timerEndsAt changed, it refreshes once more (#3).
      currentNow = secondEnd.add(const Duration(seconds: 1));
      await tester.pump(const Duration(seconds: 1));
      await tester.pump(const Duration(milliseconds: 50));
      expect(loadCount, 3);

      // Subsequent ticks do not reload again for the same secondEnd.
      await tester.pump(const Duration(seconds: 1));
      await tester.pump(const Duration(seconds: 1));
      expect(loadCount, 3);
    },
  );

  testWidgets(
    'idle screen with no active timers cancels countdown and does not tick',
    (tester) async {
      final repo = MockTenantRepository();
      final fixedNow = DateTime.utc(2026, 12, 10, 5, 0, 0);
      var nowCalls = 0;

      when(() => repo.myAuthProfile())
          .thenAnswer((_) async => {'tenantId': 'tenant-100'});
      when(() => repo.myWashingMachines()).thenAnswer((_) async => [
            {
              '_id': 'm-free',
              'machineNumber': '1',
              'floorLabel': 'Floor 2',
              'status': 'available',
            },
          ]);

      await pumpWashingMachinesScreen(
        tester,
        repo,
        now: () {
          nowCalls++;
          return fixedNow;
        },
      );
      expect(find.text('Free now'), findsOneWidget);

      final callsAfterLoad = nowCalls;
      for (var i = 0; i < 5; i++) {
        await tester.pump(const Duration(seconds: 1));
      }
      // No periodic timer tick should invoke _now() on an idle screen.
      expect(nowCalls, callsAfterLoad);
    },
  );

  testWidgets(
    'pull to refresh clears tracked expired timer keys',
    (tester) async {
      final repo = MockTenantRepository();
      final fixedNow = DateTime.utc(2026, 12, 10, 5, 0, 0);
      final expiredAt = fixedNow.subtract(const Duration(minutes: 5));
      var loadCount = 0;

      when(() => repo.myAuthProfile())
          .thenAnswer((_) async => {'tenantId': 'tenant-100'});
      when(() => repo.myWashingMachines()).thenAnswer((_) async {
        loadCount++;
        return [
          {
            '_id': 'm-expired',
            'machineNumber': '1',
            'floorLabel': 'Floor 2',
            'status': 'in_use',
            'timerDuration': 45,
            'timerEndsAt': expiredAt.toIso8601String(),
            'currentUser': {'id': 'tenant-204', 'room': '204'},
          },
        ];
      });

      await pumpWashingMachinesScreen(tester, repo, now: () => fixedNow);
      expect(loadCount, 1);

      // First expiry triggers one silent reload (#2) and stops.
      await tester.pump(const Duration(seconds: 1));
      await tester.pump(const Duration(milliseconds: 50));
      expect(loadCount, 2);

      // User pulls to refresh (#3), clearing tracked expired timer keys.
      await tester.drag(find.byType(ListView), const Offset(0, 300));
      await tester.pumpAndSettle();
      expect(loadCount, 3);

      // After pull-to-refresh, the expired timer is eligible for one silent reload (#4), then stops again.
      await tester.pump(const Duration(seconds: 1));
      await tester.pump(const Duration(milliseconds: 50));
      expect(loadCount, 4);

      await tester.pump(const Duration(seconds: 2));
      expect(loadCount, 4);
    },
  );

  testWidgets(
    'machine end time is formatted in IST regardless of host timezone',
    (tester) async {
      final repo = MockTenantRepository();
      final fixedNow = DateTime.utc(2026, 12, 10, 3, 30, 0);
      when(() => repo.myAuthProfile())
          .thenAnswer((_) async => {'tenantId': 'tenant-100'});
      when(() => repo.myWashingMachines()).thenAnswer((_) async => [
            {
              '_id': 'm-ist-1',
              'machineNumber': '1',
              'floorLabel': 'Floor 2',
              'status': 'in_use',
              'timerDuration': 45,
              // 04:00 UTC == 09:30 IST
              'timerEndsAt': '2026-12-10T04:00:00Z',
              'currentUser': {'id': 'tenant-100', 'room': '201'},
            },
            {
              '_id': 'm-ist-2',
              'machineNumber': '2',
              'floorLabel': 'Floor 2',
              'status': 'in_use',
              'timerDuration': 45,
              // 20:45 UTC == 02:15 IST (next day wraparound)
              'timerEndsAt': '2026-12-10T20:45:00Z',
              'currentUser': {'id': 'tenant-204', 'room': '204'},
            },
          ]);

      await pumpWashingMachinesScreen(tester, repo, now: () => fixedNow);

      expect(find.text('Yours until 09:30'), findsOneWidget);
      expect(find.text('Free at 02:15'), findsOneWidget);
    },
  );

  testWidgets(
    'zero, negative, and missing timerDuration yield null progress while positive duration computes clamped progress',
    (tester) async {
      final repo = MockTenantRepository();
      final fixedNow = DateTime.utc(2026, 12, 10, 4, 0, 0);
      final tenMinsLater = fixedNow.add(const Duration(minutes: 10));
      when(() => repo.myAuthProfile())
          .thenAnswer((_) async => {'tenantId': 'tenant-100'});
      when(() => repo.myWashingMachines()).thenAnswer((_) async => [
            {
              '_id': 'm-zero',
              'machineNumber': '1',
              'floorLabel': 'Floor 2',
              'status': 'in_use',
              'timerDuration': 0,
              'timerEndsAt': fixedNow.toIso8601String(),
              'currentUser': {'id': 'tenant-100', 'room': '201'},
            },
            {
              '_id': 'm-neg',
              'machineNumber': '2',
              'floorLabel': 'Floor 2',
              'status': 'in_use',
              'timerDuration': -15,
              'timerEndsAt': tenMinsLater.toIso8601String(),
              'currentUser': {'id': 'tenant-204', 'room': '204'},
            },
            {
              '_id': 'm-missing',
              'machineNumber': '3',
              'floorLabel': 'Floor 2',
              'status': 'in_use',
              'timerEndsAt': tenMinsLater.toIso8601String(),
              'currentUser': {'id': 'tenant-205', 'room': '205'},
            },
            {
              '_id': 'm-valid',
              'machineNumber': '4',
              'floorLabel': 'Floor 2',
              'status': 'in_use',
              'timerDuration': 20,
              'timerEndsAt': tenMinsLater.toIso8601String(),
              'currentUser': {'id': 'tenant-206', 'room': '206'},
            },
          ]);

      await pumpWashingMachinesScreen(tester, repo, now: () => fixedNow);
      expect(tester.takeException(), isNull);

      final painters = tester
          .widgetList<CustomPaint>(find.byType(CustomPaint))
          .map((w) => w.painter)
          .whereType<WashingMachinePainter>()
          .toList();
      expect(painters, hasLength(4));
      expect(painters[0].progress, isNull);
      expect(painters[1].progress, isNull);
      expect(painters[2].progress, isNull);
      expect(painters[3].progress, closeTo(0.5, 0.01));
    },
  );

  test('WashingMachinePainter skips drawArc for non-finite progress values',
      () {
    for (final value in [double.nan, double.infinity, double.negativeInfinity]) {
      final recorder = ui.PictureRecorder();
      final canvas = Canvas(recorder);
      final painter = WashingMachinePainter(
        enamel: Colors.white,
        line: Colors.black,
        ring: Colors.green,
        face: Colors.grey,
        progress: value,
      );
      expect(() => painter.paint(canvas, const Size(170, 220)), returnsNormally);
      recorder.endRecording();
    }
  });

  testWidgets(
    'falls back to floorWashingMachines on 404 and supports claim and release',
    (tester) async {
      final repo = MockTenantRepository();
      final fixedNow = DateTime.utc(2026, 12, 10, 4, 0, 0);
      var claimed = false;

      when(() => repo.myWashingMachines())
          .thenThrow(ApiException(message: 'Not found', statusCode: 404));
      when(() => repo.tenantProfile('tenant-100')).thenAnswer((_) async => {
            '_id': 'tenant-100',
            'room': {'_id': 'room-201', 'floorId': 'floor-2'},
          });
      when(() => repo.floorWashingMachines('floor-2')).thenAnswer((_) async => {
            'floor': {'label': 'Floor 2', 'floorNumber': 2},
            'machines': [
              {
                '_id': 'm-1',
                'machineNumber': '1',
                'status': claimed ? 'in_use' : 'available',
                if (claimed) 'timerDuration': 45,
                if (claimed)
                  'timerEndsAt': fixedNow
                      .add(const Duration(minutes: 45))
                      .toIso8601String(),
                if (claimed)
                  'currentUser': {'id': 'tenant-100', 'room': '201'},
              },
            ],
          });
      when(() => repo.claimWashingMachine('m-1')).thenAnswer((_) async {
        claimed = true;
      });
      when(() => repo.releaseWashingMachine('m-1')).thenAnswer((_) async {
        claimed = false;
      });

      await pumpWashingMachinesScreen(tester, repo, now: () => fixedNow);
      expect(find.text('Washing Machines · Floor 2'), findsOneWidget);
      expect(find.text('Claim'), findsOneWidget);

      await tester.tap(find.text('Claim'));
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 50));
      verify(() => repo.claimWashingMachine('m-1')).called(1);
      expect(find.text('Release'), findsOneWidget);
      expect(find.text('Yours until 10:15'), findsOneWidget);

      await tester.tap(find.text('Release'));
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 50));
      verify(() => repo.releaseWashingMachine('m-1')).called(1);
      expect(find.text('Claim'), findsOneWidget);

      // Zero auth/me calls and floorId cached after initial 404 resolution.
      verifyNever(() => repo.myAuthProfile());
      verify(() => repo.tenantProfile('tenant-100')).called(1);
    },
  );

  testWidgets(
    'mount, claim, and release refresh in 1 GET /washing-machines request without calling auth/me',
    (tester) async {
      final repo = MockTenantRepository();
      final fixedNow = DateTime.utc(2026, 12, 10, 4, 0, 0);
      var claimed = false;

      when(() => repo.myWashingMachines()).thenAnswer((_) async => [
            {
              '_id': 'm-1',
              'machineNumber': '1',
              'floorLabel': 'Floor 2',
              'status': claimed ? 'in_use' : 'available',
              if (claimed) 'timerDuration': 45,
              if (claimed)
                'timerEndsAt': fixedNow
                    .add(const Duration(minutes: 45))
                    .toIso8601String(),
              if (claimed) 'currentUser': {'id': 'tenant-100', 'room': '201'},
            },
          ]);
      when(() => repo.claimWashingMachine('m-1')).thenAnswer((_) async {
        claimed = true;
      });
      when(() => repo.releaseWashingMachine('m-1')).thenAnswer((_) async {
        claimed = false;
      });

      await pumpWashingMachinesScreen(tester, repo, now: () => fixedNow);
      verify(() => repo.myWashingMachines()).called(1);

      await tester.tap(find.text('Claim'));
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 50));
      verify(() => repo.myWashingMachines()).called(1);

      await tester.tap(find.text('Release'));
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 50));
      verify(() => repo.myWashingMachines()).called(1);

      verifyNever(() => repo.myAuthProfile());
      verifyNever(() => repo.tenantProfile(any()));
      verifyNever(() => repo.myFloorId(any()));
    },
  );
}
