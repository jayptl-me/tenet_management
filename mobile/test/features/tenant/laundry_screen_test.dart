import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mocktail/mocktail.dart';
import 'package:tenet_pg_portal/core/models/user.dart';
import 'package:tenet_pg_portal/core/network/paginated_response.dart';
import 'package:tenet_pg_portal/features/auth/providers/auth_provider.dart';
import 'package:tenet_pg_portal/features/shared/widgets/portal_widgets.dart';
import 'package:tenet_pg_portal/features/tenant/data/tenant_repository.dart';
import 'package:tenet_pg_portal/features/tenant/presentation/laundry_screen.dart';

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

Future<void> pumpLaundryScreen(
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
    child: MaterialApp(home: TenantLaundryScreen(now: now)),
  ));
  await tester.pumpAndSettle();
}

void main() {
  testWidgets('the next-slot card can cancel itself', (tester) async {
    final repo = MockTenantRepository();
    final now = DateTime.now();
    final past = now.subtract(const Duration(days: 1));
    final future = now.add(const Duration(days: 1));
    String date(DateTime value) =>
        '${value.year.toString().padLeft(4, '0')}-${value.month.toString().padLeft(2, '0')}-${value.day.toString().padLeft(2, '0')}';

    when(() => repo.laundrySlots(page: any(named: 'page'))).thenAnswer(
      (_) async => PaginatedResponse.singlePage([
        {
          '_id': 'past-slot',
          'slotDate': date(past),
          'slotTime': '09:00',
          'cancelCutoff': DateTime(past.year, past.month, past.day, 9)
              .toUtc()
              .toIso8601String(),
          'status': 'confirmed',
        },
        {
          '_id': 'next-slot',
          'slotDate': date(future),
          'slotTime': '09:00',
          'cancelCutoff': DateTime(future.year, future.month, future.day, 9)
              .toUtc()
              .toIso8601String(),
          'status': 'booked',
        },
      ]),
    );

    await pumpLaundryScreen(tester, repo);

    final nextCard = find.ancestor(
      of: find.text('Your next laundry slot'),
      matching: find.byType(Card),
    );
    expect(
      find.descendant(of: nextCard, matching: find.byTooltip('Cancel slot')),
      findsOneWidget,
    );
    expect(
      find.descendant(
          of: find.byType(ListCard), matching: find.byTooltip('Cancel slot')),
      findsNothing,
    );
  });

  testWidgets('a booked range remains cancellable at 09:00 until its 10:00 end',
      (tester) async {
    final repo = MockTenantRepository();
    final now = DateTime(2026, 12, 10, 9);
    when(() => repo.laundrySlots(page: any(named: 'page'))).thenAnswer(
      (_) async => PaginatedResponse.singlePage([
        {
          '_id': 'range-slot',
          'slotDate': '2026-12-10',
          'slotTime': '08:00-10:00',
          'cancelCutoff':
              DateTime(2026, 12, 10, 10).toUtc().toIso8601String(),
          'status': 'booked',
        },
      ]),
    );

    await pumpLaundryScreen(tester, repo, now: () => now);

    expect(find.text('Your next laundry slot'), findsOneWidget);
    expect(find.byTooltip('Cancel slot'), findsOneWidget);
  });

  testWidgets('a booked range is not cancellable at 10:01 after its end',
      (tester) async {
    final repo = MockTenantRepository();
    final now = DateTime(2026, 12, 10, 10, 1);
    when(() => repo.laundrySlots(page: any(named: 'page'))).thenAnswer(
      (_) async => PaginatedResponse.singlePage([
        {
          '_id': 'range-slot',
          'slotDate': '2026-12-10',
          'slotTime': '08:00-10:00',
          'cancelCutoff':
              DateTime(2026, 12, 10, 10).toUtc().toIso8601String(),
          'status': 'booked',
        },
      ]),
    );

    await pumpLaundryScreen(tester, repo, now: () => now);

    expect(find.text('Your next laundry slot'), findsNothing);
    expect(find.byTooltip('Cancel slot'), findsNothing);
  });

  testWidgets('an unreadable cutoff tells the resident to ask the office',
      (tester) async {
    final repo = MockTenantRepository();
    final now = DateTime(2026, 12, 10, 9);
    when(() => repo.laundrySlots(page: any(named: 'page'))).thenAnswer(
      (_) async => PaginatedResponse.singlePage([
        {
          '_id': 'unreadable-slot',
          'slotDate': 'not-a-readable-date',
          'slotTime': '08:00-10:00',
          'cancelCutoff': null,
          'status': 'booked',
        },
      ]),
    );

    await pumpLaundryScreen(tester, repo, now: () => now);

    expect(find.byTooltip('Cancel slot'), findsNothing);
    expect(
      find.text(
          "Cancellation isn't available for this booking — ask the office."),
      findsOneWidget,
    );
    expect(find.text('This booking window has closed.'), findsNothing);
  });

  testWidgets('a closed cutoff says the booking window has closed',
      (tester) async {
    final repo = MockTenantRepository();
    final now = DateTime(2026, 12, 10, 10, 1);
    when(() => repo.laundrySlots(page: any(named: 'page'))).thenAnswer(
      (_) async => PaginatedResponse.singlePage([
        {
          '_id': 'closed-slot',
          'slotDate': '2026-12-10',
          'slotTime': '08:00-10:00',
          'cancelCutoff':
              DateTime(2026, 12, 10, 10).toUtc().toIso8601String(),
          'status': 'booked',
        },
      ]),
    );

    await pumpLaundryScreen(tester, repo, now: () => now);

    expect(find.byTooltip('Cancel slot'), findsNothing);
    expect(find.text('This booking window has closed.'), findsOneWidget);
    expect(
      find.text(
          "Cancellation isn't available for this booking — ask the office."),
      findsNothing,
    );
  });

  testWidgets('a laundry range renders both window ends', (tester) async {
    final repo = MockTenantRepository();
    final now = DateTime(2026, 12, 10, 9);
    when(() => repo.laundrySlots(page: any(named: 'page'))).thenAnswer(
      (_) async => PaginatedResponse.singlePage([
        {
          '_id': 'range-slot',
          'slotDate': '2026-12-10',
          'slotTime': '08:00-10:00',
          'cancelCutoff':
              DateTime(2026, 12, 10, 10).toUtc().toIso8601String(),
          'status': 'booked',
        },
      ]),
    );

    await pumpLaundryScreen(tester, repo, now: () => now);

    final nextCard = find.ancestor(
      of: find.text('Your next laundry slot'),
      matching: find.byType(Card),
    );
    expect(
      find.descendant(of: nextCard, matching: find.textContaining('08:00')),
      findsOneWidget,
    );
    expect(
      find.descendant(of: nextCard, matching: find.textContaining('10:00')),
      findsOneWidget,
    );
  });

  testWidgets('a single laundry time grows no fake window end', (tester) async {
    final repo = MockTenantRepository();
    final now = DateTime(2026, 12, 10, 8);
    when(() => repo.laundrySlots(page: any(named: 'page'))).thenAnswer(
      (_) async => PaginatedResponse.singlePage([
        {
          '_id': 'single-slot',
          'slotDate': '2026-12-10',
          'slotTime': '09:00',
          'cancelCutoff': DateTime(2026, 12, 10, 9).toUtc().toIso8601String(),
          'status': 'booked',
        },
      ]),
    );

    await pumpLaundryScreen(tester, repo, now: () => now);

    final nextCard = find.ancestor(
      of: find.text('Your next laundry slot'),
      matching: find.byType(Card),
    );
    expect(
      find.descendant(of: nextCard, matching: find.textContaining('09:00')),
      findsOneWidget,
    );
    expect(
      find.descendant(of: nextCard, matching: find.textContaining('10:00')),
      findsNothing,
    );
    expect(
      find.descendant(of: nextCard, matching: find.textContaining('–')),
      findsNothing,
    );
  });

  testWidgets('one booked slot does not render the no-slots empty state',
      (tester) async {
    final repo = MockTenantRepository();
    final now = DateTime(2026, 12, 10, 9);
    when(() => repo.laundrySlots(page: any(named: 'page'))).thenAnswer(
      (_) async => PaginatedResponse.singlePage([
        {
          '_id': 'only-slot',
          'slotDate': '2026-12-11',
          'slotTime': '08:00-10:00',
          'cancelCutoff':
              DateTime(2026, 12, 11, 10).toUtc().toIso8601String(),
          'status': 'booked',
        },
      ]),
    );

    await pumpLaundryScreen(tester, repo, now: () => now);

    expect(find.text('Your next laundry slot'), findsOneWidget);
    expect(find.text('No laundry slots'), findsNothing);
    expect(
      find.textContaining('No slot is booked yet'),
      findsNothing,
    );
  });

  testWidgets('the time sheet opens on the booked time instead of throwing',
      (tester) async {
    final repo = MockTenantRepository();
    when(() => repo.laundrySlots(page: any(named: 'page')))
        .thenAnswer((_) async => PaginatedResponse.empty());

    await pumpLaundryScreen(tester, repo);

    // The booking form is seeded at 10:00, and the tile shows it before the
    // sheet exists.
    expect(find.text('10:00 AM'), findsOneWidget);

    await tester.ensureVisible(find.byIcon(Icons.schedule));
    await tester.tap(find.byIcon(Icons.schedule));
    await tester.pumpAndSettle();

    // Without the fix the sheet's first build read a wheel controller with no
    // attached position, so it never drew: "FixedExtentScrollController
    // .selectedItem cannot be accessed before a scroll view is built with it."
    expect(tester.takeException(), isNull);
    expect(find.text('Laundry time'), findsOneWidget);

    // The sheet's read-back line, not the tile behind it, shows the seed.
    final sheetBody = find
        .ancestor(of: find.text('Laundry time'), matching: find.byType(Column))
        .first;
    expect(
      find.descendant(of: sheetBody, matching: find.text('10:00 AM')),
      findsOneWidget,
    );
  });

  testWidgets('zero slots still renders the no-slots empty state',
      (tester) async {
    final repo = MockTenantRepository();
    when(() => repo.laundrySlots(page: any(named: 'page')))
        .thenAnswer((_) async => PaginatedResponse.empty());

    await pumpLaundryScreen(tester, repo);

    expect(find.text('No laundry slots'), findsOneWidget);
    expect(
      find.textContaining('No slot is booked yet'),
      findsOneWidget,
    );
  });
}
