import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mocktail/mocktail.dart';
import 'package:tenet_pg_portal/features/tenant/data/tenant_repository.dart';
import 'package:tenet_pg_portal/features/tenant/presentation/dues_screen.dart';

class MockTenantRepository extends Mock implements TenantRepository {}

void main() {
  late MockTenantRepository repo;

  setUp(() {
    repo = MockTenantRepository();
    when(() => repo.myInvoices()).thenAnswer((_) async => []);
  });

  Widget buildSubject() {
    return ProviderScope(
      overrides: [
        tenantRepositoryProvider.overrideWithValue(repo),
      ],
      child: const MaterialApp(home: TenantDuesScreen()),
    );
  }

  Future<void> pumpDues(WidgetTester tester) async {
    tester.view.physicalSize = const Size(1200, 2400);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);

    await tester.pumpWidget(buildSubject());
    await tester.pumpAndSettle();
  }

  // One open invoice whose total the server could not compute. The server
  // counts it separately and leaves it out of totalDue, so the screen must
  // say the amount is unavailable instead of printing the known sum alone.
  void stubDues({required num totalDue, required int unknown}) {
    when(() => repo.myDues()).thenAnswer((_) async => {
          'totalDue': totalDue,
          'depositHeld': 5000,
          'unknownBalanceInvoices': unknown,
          'unpaidInvoices': [
            {
              '_id': 'inv-9',
              'invoiceNumber': 'INV-9',
              'month': '2026-11',
              'totalAmount': 0,
              'remaining': null,
              'status': 'pending',
            },
          ],
        });
  }

  testWidgets('the total names the bill it cannot price and Pay stays',
      (tester) async {
    stubDues(totalDue: 4500, unknown: 1);

    await pumpDues(tester);

    expect(find.text('₹4,500 + 1 bill unavailable'), findsOneWidget);
    expect(find.text('Pay the outstanding balance'), findsOneWidget);
  });

  testWidgets('an unknown-only balance still offers Pay', (tester) async {
    stubDues(totalDue: 0, unknown: 1);

    await pumpDues(tester);

    expect(find.text('Pay the outstanding balance'), findsOneWidget);
    expect(find.text('1 bill unavailable'), findsOneWidget);
  });

  // D5: the unknown invoice's row must not print a fabricated ₹0 total.
  testWidgets('an unknown invoice row never prints a zero total',
      (tester) async {
    stubDues(totalDue: 0, unknown: 1);

    await pumpDues(tester);

    expect(find.textContaining('total ₹0'), findsNothing);
    expect(find.textContaining('balance unavailable'), findsOneWidget);
  });

  testWidgets('a fully known balance reads exactly as before', (tester) async {
    when(() => repo.myDues()).thenAnswer((_) async => {
          'totalDue': 4500,
          'depositHeld': 5000,
          'unpaidInvoices': [
            {
              '_id': 'inv-9',
              'invoiceNumber': 'INV-9',
              'month': '2026-11',
              'totalAmount': 4500,
              'remaining': 4500,
              'status': 'pending',
            },
          ],
        });

    await pumpDues(tester);

    expect(find.text('₹4,500'), findsOneWidget);
    expect(find.textContaining('unavailable'), findsNothing);
    expect(find.text('Pay the outstanding balance'), findsOneWidget);
  });
}
