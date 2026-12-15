import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:mocktail/mocktail.dart';
import 'package:tenet_pg_portal/core/models/user.dart';
import 'package:tenet_pg_portal/features/auth/providers/auth_provider.dart';
import 'package:tenet_pg_portal/features/shared/widgets/portal_widgets.dart';
import 'package:tenet_pg_portal/features/tenant/data/tenant_repository.dart';
import 'package:tenet_pg_portal/features/tenant/presentation/notifications_screen.dart';

class MockTenantRepository extends Mock implements TenantRepository {}

class _FakeAuthNotifier extends StateNotifier<AuthState>
    implements AuthNotifier {
  _FakeAuthNotifier()
      : super(
          const AuthState(
            user: AppUser(
              id: 'u-1',
              name: 'Rohan',
              email: 'rohan@example.com',
              phone: '+919999999999',
              role: AppRole.tenant,
              isActive: true,
            ),
            isLoading: false,
          ),
        );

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

void main() {
  late MockTenantRepository repo;

  setUp(() {
    repo = MockTenantRepository();
    when(() => repo.markNotificationRead(any())).thenAnswer((_) async {});
    when(() => repo.markAllNotificationsRead()).thenAnswer((_) async {});
  });

  GoRouter createRouter() {
    return GoRouter(
      initialLocation: '/tenant/notifications',
      routes: [
        GoRoute(
          path: '/tenant/notifications',
          builder: (_, __) => const TenantNotificationsScreen(),
        ),
        GoRoute(
          path: '/tenant/invoices/:id',
          builder: (_, state) =>
              Scaffold(body: Text('Invoice ${state.pathParameters['id']}')),
        ),
        GoRoute(
          path: '/tenant/payments',
          builder: (_, __) => const Scaffold(body: Text('Payments Route')),
        ),
        GoRoute(
          path: '/tenant/complaints/:id',
          builder: (_, state) =>
              Scaffold(body: Text('Complaint ${state.pathParameters['id']}')),
        ),
        GoRoute(
          path: '/tenant/electricity',
          builder: (_, __) => const Scaffold(body: Text('Electricity Route')),
        ),
        GoRoute(
          path: '/tenant/notices',
          builder: (_, __) => const Scaffold(body: Text('Notices Route')),
        ),
        GoRoute(
          path: '/tenant/services',
          builder: (_, __) => const Scaffold(body: Text('Services Route')),
        ),
        GoRoute(
          path: '/tenant/meals',
          builder: (_, __) => const Scaffold(body: Text('Meals Route')),
        ),
        GoRoute(
          path: '/tenant/profile',
          builder: (_, __) => const Scaffold(body: Text('Profile Route')),
        ),
      ],
    );
  }

  Widget buildApp(GoRouter router) {
    return ProviderScope(
      overrides: [
        tenantRepositoryProvider.overrideWithValue(repo),
        authProvider.overrideWith((_) => _FakeAuthNotifier()),
      ],
      child: MaterialApp.router(routerConfig: router),
    );
  }

  testWidgets(
      'payment_reminder pushes invoice detail so Back returns to Notifications',
      (tester) async {
    when(() => repo.myNotifications(userId: 'u-1')).thenAnswer((_) async => [
          {
            'id': 'n-pay',
            'type': 'payment_reminder',
            'title': 'Rent due soon',
            'body': 'Invoice INV-42 is due on Friday.',
            'isRead': false,
            'data': {'invoiceId': 'inv-42'},
          },
        ]);

    final router = createRouter();
    await tester.pumpWidget(buildApp(router));
    await tester.pumpAndSettle();

    await tester.tap(find.text('Rent due soon'));
    await tester.pumpAndSettle();

    expect(find.text('Invoice inv-42'), findsOneWidget);
    verify(() => repo.markNotificationRead('n-pay')).called(1);

    expect(router.canPop(), isTrue);
    router.pop();
    await tester.pumpAndSettle();

    expect(find.text('Notifications'), findsOneWidget);
  });

  testWidgets('routes all remaining notification types and dialogs',
      (tester) async {
    tester.view.physicalSize = const Size(800, 1800);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);

    when(() => repo.myNotifications(userId: 'u-1')).thenAnswer((_) async => [
          {
            'id': 'n-emg',
            'type': 'emergency',
            'title': 'Water shutoff',
            'body': 'Main valve closed until 6 PM.',
            'isRead': true,
          },
          {
            'id': 'n-ver',
            'type': 'payment_verified',
            'title': 'Payment verified',
            'body': 'Receipt is ready.',
            'isRead': true,
          },
          {
            'id': 'n-cmp',
            'type': 'complaint_update',
            'title': 'Complaint updated',
            'body': 'Assigned to electrician.',
            'isRead': true,
            'data': {'complaintId': 'cmp-7'},
          },
          {
            'id': 'n-elec',
            'type': 'electricity_bill',
            'title': 'Electricity bill ready',
            'body': 'November reading posted.',
            'isRead': true,
          },
          {
            'id': 'n-ann',
            'type': 'announcement',
            'title': 'New notice',
            'body': 'Check the notice board.',
            'isRead': true,
          },
          {
            'id': 'n-svc',
            'type': 'service_update',
            'title': 'Wi-Fi maintenance',
            'body': 'Router replaced.',
            'isRead': true,
          },
          {
            'id': 'n-meal',
            'type': 'meal_feedback',
            'title': 'Rate dinner',
            'body': 'Share your meal feedback.',
            'isRead': true,
          },
          {
            'id': 'n-wel',
            'type': 'welcome',
            'title': 'Welcome to Sunrise PG',
            'body': 'Complete your profile.',
            'isRead': true,
          },
          {
            'id': 'n-other',
            'type': 'general',
            'title': 'General update',
            'body': 'Office hours changed.',
            'isRead': true,
          },
        ]);

    final router = createRouter();
    await tester.pumpWidget(buildApp(router));
    await tester.pumpAndSettle();

    // 1. emergency dialog
    expect(find.text('ALERT'), findsOneWidget);
    await tester.tap(find.text('Water shutoff'));
    await tester.pumpAndSettle();
    expect(find.byType(AlertDialog), findsOneWidget);
    expect(find.text('Main valve closed until 6 PM.'), findsNWidgets(2));
    expect(find.text('Copy'), findsOneWidget);
    await tester.tap(find.text('Close'));
    await tester.pumpAndSettle();
    expect(find.byType(AlertDialog), findsNothing);

    // 2. complaint_update
    await tester.tap(find.text('Complaint updated'));
    await tester.pumpAndSettle();
    expect(find.text('Complaint cmp-7'), findsOneWidget);
    router.pop();
    await tester.pumpAndSettle();

    // 3. electricity_bill
    await tester.tap(find.text('Electricity bill ready'));
    await tester.pumpAndSettle();
    expect(find.text('Electricity Route'), findsOneWidget);
    router.pop();
    await tester.pumpAndSettle();

    // 4. announcement
    await tester.tap(find.text('New notice'));
    await tester.pumpAndSettle();
    expect(find.text('Notices Route'), findsOneWidget);
    router.pop();
    await tester.pumpAndSettle();

    // 5. service_update
    await tester.tap(find.text('Wi-Fi maintenance'));
    await tester.pumpAndSettle();
    expect(find.text('Services Route'), findsOneWidget);
    router.pop();
    await tester.pumpAndSettle();

    // 6. meal_feedback
    await tester.tap(find.text('Rate dinner'));
    await tester.pumpAndSettle();
    expect(find.text('Meals Route'), findsOneWidget);
    router.pop();
    await tester.pumpAndSettle();

    // 7. welcome
    await tester.tap(find.text('Welcome to Sunrise PG'));
    await tester.pumpAndSettle();
    expect(find.text('Profile Route'), findsOneWidget);
    router.pop();
    await tester.pumpAndSettle();

    // 8. fallback / unknown type opens dialog
    await tester.tap(find.text('General update'));
    await tester.pumpAndSettle();
    expect(find.byType(AlertDialog), findsOneWidget);
    await tester.tap(find.text('Close'));
    await tester.pumpAndSettle();

    // 9. payment_verified uses context.go('/tenant/payments')
    await tester.tap(find.text('Payment verified'));
    await tester.pumpAndSettle();
    expect(find.text('Payments Route'), findsOneWidget);
  });

  testWidgets('Mark all read marks all notifications read and hides action',
      (tester) async {
    when(() => repo.myNotifications(userId: 'u-1')).thenAnswer((_) async => [
          {
            'id': 'n-1',
            'type': 'general',
            'title': 'First notice',
            'body': 'Unread item',
            'isRead': false,
          },
          {
            'id': 'n-2',
            'type': 'general',
            'title': 'Second notice',
            'body': 'Another unread item',
            'isRead': false,
          },
        ]);

    await tester.pumpWidget(buildApp(createRouter()));
    await tester.pumpAndSettle();

    expect(find.text('Mark all read'), findsOneWidget);

    await tester.tap(find.text('Mark all read'));
    await tester.pumpAndSettle();

    verify(() => repo.markAllNotificationsRead()).called(1);
    expect(find.text('Mark all read'), findsNothing);
  });

  testWidgets('shows empty state and error banner with retry', (tester) async {
    var calls = 0;
    when(() => repo.myNotifications(userId: 'u-1')).thenAnswer((_) async {
      calls++;
      if (calls == 1) throw Exception('Server error');
      return const [];
    });

    await tester.pumpWidget(buildApp(createRouter()));
    await tester.pumpAndSettle();

    expect(find.byType(ErrorBanner), findsOneWidget);

    await tester.tap(find.text('Retry'));
    await tester.pumpAndSettle();

    expect(find.byType(ErrorBanner), findsNothing);
    expect(find.text('No notifications'), findsOneWidget);
  });
}
