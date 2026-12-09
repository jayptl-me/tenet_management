import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mocktail/mocktail.dart';
import 'package:tenet_pg_portal/features/tenant/data/tenant_repository.dart';
import 'package:tenet_pg_portal/features/tenant/presentation/invoice_detail_screen.dart';

class MockTenantRepository extends Mock implements TenantRepository {}

/// One invoice whose total is not known. The server reports `balance: null`
/// and the contract is that null means "still outstanding", never zero.
Map<String, dynamic> unknownBalanceInvoice({num? total = 12000}) {
  return {
    '_id': 'inv-null',
    'invoiceNumber': 'INV-2026-006',
    'month': '2026-06',
    'totalAmount': total,
    'paidAmount': 0,
    'balance': null,
    'status': 'sent',
    'dueDate': '2026-06-05',
  };
}

void main() {
  late MockTenantRepository mockRepo;

  setUp(() {
    mockRepo = MockTenantRepository();
    when(() => mockRepo.myElectricityReadings(month: any(named: 'month')))
        .thenAnswer((_) async => {'readings': <Object>[]});
  });

  Widget buildSubject(Map<String, dynamic> invoice) {
    when(() => mockRepo.invoiceDetail('inv-null'))
        .thenAnswer((_) async => invoice);
    return ProviderScope(
      overrides: [
        tenantRepositoryProvider.overrideWithValue(mockRepo),
      ],
      child: const MaterialApp(
        home: TenantInvoiceDetailScreen(invoiceId: 'inv-null'),
      ),
    );
  }

  /// A tall surface builds the whole page, so the Pay button at the end of
  /// the scrolling list is really in the tree without scrolling.
  Future<void> openInvoice(
    WidgetTester tester,
    Map<String, dynamic> invoice,
  ) async {
    tester.view.physicalSize = const Size(900, 2400);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    await tester.pumpWidget(buildSubject(invoice));
    await tester.pumpAndSettle();
  }

  testWidgets(
      'a null balance reads "balance unavailable", not a zero amount, and Pay stays available',
      (tester) async {
    await openInvoice(tester, unknownBalanceInvoice());

    expect(find.text('Balance'), findsOneWidget);
    expect(find.text('balance unavailable'), findsOneWidget);
    // A null balance is an unknown total: it is still outstanding, so the
    // resident can still pay it.
    expect(find.text('Pay / Submit UTR'), findsOneWidget);
  });

  testWidgets('a paid invoice with a null balance keeps Pay hidden',
      (tester) async {
    await openInvoice(tester, unknownBalanceInvoice()..['status'] = 'paid');

    expect(find.text('Fully settled'), findsOneWidget);
    expect(find.text('Pay / Submit UTR'), findsNothing);
  });
}
