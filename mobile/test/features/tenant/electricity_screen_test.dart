import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:mocktail/mocktail.dart';
import 'package:tenet_pg_portal/features/shared/widgets/portal_widgets.dart';
import 'package:tenet_pg_portal/features/tenant/data/tenant_repository.dart';
import 'package:tenet_pg_portal/features/tenant/presentation/electricity_screen.dart';

class MockTenantRepository extends Mock implements TenantRepository {}

void main() {
  late MockTenantRepository repo;

  setUp(() {
    repo = MockTenantRepository();
  });

  Map<String, dynamic> samplePayload({
    String roomNumber = 'B-204',
    List<Map<String, dynamic>>? readings,
  }) {
    return {
      'roomNumber': roomNumber,
      'readings': readings ??
          [
            {
              'month': '2026-11',
              'status': 'finalized',
              'tenantShare': 1250,
              'occupantCount': 2,
              'roomTotalAmount': 2500,
              'previousReading': 1020,
              'currentReading': 1270,
              'unitsConsumed': 250,
              'ratePerUnit': 10,
              'variance': 120,
              'computedRoomTotal': 2380,
              'varianceReason': 'Common meter surcharge applied.',
              'billImageUrl': 'https://example.com/bill-nov.pdf',
            },
            {
              'month': '2026-10',
              'status': 'finalized',
              'tenantShare': 980,
              'occupantCount': 2,
              'roomTotalAmount': 1960,
              'previousReading': 824,
              'currentReading': 1020,
              'unitsConsumed': 196,
              'ratePerUnit': 10,
              'variance': 0,
              'billImageUrl': 'https://example.com/bill-oct.png',
            },
          ],
    };
  }

  Widget buildApp({String? initialMonth}) {
    return ProviderScope(
      overrides: [
        tenantRepositoryProvider.overrideWithValue(repo),
      ],
      child: MaterialApp(
        home: TenantElectricityScreen(initialMonth: initialMonth),
      ),
    );
  }

  testWidgets('renders without RenderFlex overflow at 360px and 600px widths',
      (tester) async {
    when(() => repo.myElectricityReadings()).thenAnswer(
      (_) async => samplePayload(
        roomNumber: 'B-204 (Deluxe Sharing Suite)',
      ),
    );

    addTearDown(tester.view.reset);

    for (final width in [360.0, 600.0]) {
      tester.view.physicalSize = Size(width, 900);
      tester.view.devicePixelRatio = 1.0;

      await tester.pumpWidget(buildApp());
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNull);
    }
  });

  testWidgets('syncs selected month when initialMonth changes via widget update',
      (tester) async {
    tester.view.physicalSize = const Size(800, 1400);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);

    when(() => repo.myElectricityReadings())
        .thenAnswer((_) async => samplePayload());

    final monthNotifier = ValueNotifier<String?>('2026-11');
    addTearDown(monthNotifier.dispose);

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          tenantRepositoryProvider.overrideWithValue(repo),
        ],
        child: MaterialApp(
          home: ValueListenableBuilder<String?>(
            valueListenable: monthNotifier,
            builder: (_, month, __) =>
                TenantElectricityScreen(initialMonth: month),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('₹1,250'), findsAtLeastNWidgets(1));
    expect(find.text('Why this bill needs attention'), findsOneWidget);

    monthNotifier.value = '2026-10';
    await tester.pumpAndSettle();

    expect(find.text('Why this bill needs attention'), findsNothing);
    expect(find.text('196 units'), findsOneWidget);
  });

  testWidgets('renders variance card and PDF bill proof for selected month',
      (tester) async {
    tester.view.physicalSize = const Size(800, 1600);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);

    when(() => repo.myElectricityReadings())
        .thenAnswer((_) async => samplePayload());

    await tester.pumpWidget(buildApp(initialMonth: '2026-11'));
    await tester.pumpAndSettle();

    expect(find.text('Why this bill needs attention'), findsOneWidget);
    expect(find.text('Common meter surcharge applied.'), findsOneWidget);
    expect(find.text('Bill proof'), findsOneWidget);
    expect(find.text('Open bill PDF'), findsOneWidget);
  });

  testWidgets('renders image bill proof action when billImageUrl is an image',
      (tester) async {
    tester.view.physicalSize = const Size(800, 1600);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);

    when(() => repo.myElectricityReadings())
        .thenAnswer((_) async => samplePayload());

    await tester.pumpWidget(buildApp(initialMonth: '2026-10'));
    await tester.pumpAndSettle();

    expect(find.text('Bill proof'), findsOneWidget);
    expect(find.text('Open full image'), findsOneWidget);
  });

  testWidgets('shows loading skeleton, error retry, and empty state',
      (tester) async {
    final completer = Completer<Map<String, dynamic>?>();
    var calls = 0;
    when(() => repo.myElectricityReadings()).thenAnswer((_) {
      calls++;
      if (calls == 1) return completer.future;
      if (calls == 2) return Future.value(null);
      return Future.value({'roomNumber': '101', 'readings': []});
    });

    await tester.pumpWidget(buildApp());
    await tester.pump();
    expect(find.byType(SkeletonList), findsOneWidget);

    completer.completeError(Exception('Timeout'));
    await tester.pumpAndSettle();
    expect(find.byType(ErrorBanner), findsOneWidget);

    await tester.tap(find.text('Retry'));
    await tester.pumpAndSettle();
    expect(find.text('Electricity readings unavailable.'), findsOneWidget);

    await tester.tap(find.text('Retry'));
    await tester.pumpAndSettle();
    expect(
      find.text('No electricity readings found for your room.'),
      findsOneWidget,
    );
  });
}
