import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:mocktail/mocktail.dart';
import 'package:tenet_pg_portal/features/shared/widgets/portal_widgets.dart';
import 'package:tenet_pg_portal/features/tenant/data/tenant_repository.dart';
import 'package:tenet_pg_portal/features/tenant/presentation/services_screen.dart';

class MockTenantRepository extends Mock implements TenantRepository {}

void main() {
  late MockTenantRepository repo;

  setUp(() {
    repo = MockTenantRepository();
    when(() => repo.myAuthProfile())
        .thenAnswer((_) async => {'tenantId': 'tenant-1'});
    when(() => repo.myFloorId('tenant-1')).thenAnswer((_) async => 'floor-1');
  });

  Widget buildApp({GoRouter? router}) {
    final child = router != null
        ? MaterialApp.router(routerConfig: router)
        : const MaterialApp(home: TenantServicesScreen());
    return ProviderScope(
      overrides: [
        tenantRepositoryProvider.overrideWithValue(repo),
      ],
      child: child,
    );
  }

  testWidgets('falls back to Service when serviceType is null, empty, or blank',
      (tester) async {
    tester.view.physicalSize = const Size(800, 1400);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);

    when(() => repo.floorServices('floor-1')).thenAnswer((_) async => [
          {'serviceType': null, 'status': 'operational'},
          {'serviceType': '', 'status': 'degraded'},
          {'serviceType': '   ', 'status': 'down'},
          {'serviceType': '___', 'status': 'operational'},
          {'serviceType': '  water_supply  ', 'status': 'operational'},
        ]);

    await tester.pumpWidget(buildApp());
    await tester.pumpAndSettle();

    expect(tester.takeException(), isNull);
    expect(find.text('Service'), findsNWidgets(4));
    expect(find.text('Water supply'), findsOneWidget);
  });

  testWidgets('shows loading skeleton while floor services are loading',
      (tester) async {
    final completer = Completer<List<Map<String, dynamic>>>();
    when(() => repo.floorServices('floor-1'))
        .thenAnswer((_) => completer.future);

    await tester.pumpWidget(buildApp());
    await tester.pump();

    expect(find.byType(SkeletonList), findsOneWidget);

    completer.complete(const []);
    await tester.pumpAndSettle();

    expect(find.byType(SkeletonList), findsNothing);
    expect(find.byType(EmptyState), findsOneWidget);
  });

  testWidgets('shows error banner when floorId is missing and retries on tap',
      (tester) async {
    var calls = 0;
    when(() => repo.myFloorId('tenant-1')).thenAnswer((_) async {
      calls++;
      return calls == 1 ? '' : 'floor-1';
    });
    when(() => repo.floorServices('floor-1')).thenAnswer((_) async => [
          {'serviceType': 'wifi', 'status': 'operational'},
        ]);

    await tester.pumpWidget(buildApp());
    await tester.pumpAndSettle();

    expect(find.byType(ErrorBanner), findsOneWidget);
    expect(
      find.text('Floor information not found. Contact the PG manager.'),
      findsOneWidget,
    );

    await tester.tap(find.text('Retry'));
    await tester.pumpAndSettle();

    expect(find.byType(ErrorBanner), findsNothing);
    expect(find.text('Wifi'), findsOneWidget);
  });

  testWidgets('shows error banner when repository throws', (tester) async {
    when(() => repo.floorServices('floor-1'))
        .thenThrow(Exception('Server unavailable'));

    await tester.pumpWidget(buildApp());
    await tester.pumpAndSettle();

    expect(find.byType(ErrorBanner), findsOneWidget);
  });

  testWidgets('shows empty state when no services are recorded',
      (tester) async {
    when(() => repo.floorServices('floor-1')).thenAnswer((_) async => []);

    await tester.pumpWidget(buildApp());
    await tester.pumpAndSettle();

    expect(
      find.text('No service statuses recorded for your floor.'),
      findsOneWidget,
    );
  });

  testWidgets(
      'navigates to report issue with server or fallback category and opens complaints',
      (tester) async {
    final pushedLocations = <String>[];
    final router = GoRouter(
      initialLocation: '/tenant/services',
      routes: [
        GoRoute(
          path: '/tenant/services',
          builder: (_, __) => const TenantServicesScreen(),
        ),
        GoRoute(
          path: '/tenant/complaints',
          builder: (_, state) {
            pushedLocations.add(state.uri.toString());
            return Scaffold(body: Text('Complaints ${state.uri}'));
          },
        ),
      ],
    );

    when(() => repo.floorServices('floor-1')).thenAnswer((_) async => [
          {
            'serviceType': 'water_supply',
            'status': 'degraded',
            'note': 'Low pressure in the morning',
            'openComplaintCount': 2,
          },
          {
            'serviceType': 'lift',
            'status': 'down',
            'complaintCategories': ['elevator_fault'],
            'openComplaintCount': 0,
          },
        ]);

    await tester.pumpWidget(buildApp(router: router));
    await tester.pumpAndSettle();

    expect(find.text('Low pressure in the morning'), findsOneWidget);
    expect(find.text('2 open complaints on your floor'), findsOneWidget);

    await tester.tap(find.text('Complaints'));
    await tester.pumpAndSettle();
    expect(pushedLocations.last, '/tenant/complaints');

    router.pop();
    await tester.pumpAndSettle();

    await tester.tap(find.text('Report issue').first);
    await tester.pumpAndSettle();
    expect(pushedLocations.last, '/tenant/complaints?category=water');

    router.pop();
    await tester.pumpAndSettle();

    await tester.tap(find.text('Report issue').last);
    await tester.pumpAndSettle();
    expect(pushedLocations.last, '/tenant/complaints?category=elevator_fault');
  });
}
