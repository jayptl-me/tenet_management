import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:mocktail/mocktail.dart';
import 'package:tenet_pg_portal/core/config/regional_profile.dart';
import 'package:tenet_pg_portal/core/models/user.dart';
import 'package:tenet_pg_portal/core/network/api_exception.dart';
import 'package:tenet_pg_portal/core/theme/app_theme.dart';
import 'package:tenet_pg_portal/features/auth/providers/auth_provider.dart';
import 'package:tenet_pg_portal/features/visitor/data/visitor_repository.dart';
import 'package:tenet_pg_portal/features/visitor/presentation/visitor_home_screen.dart';
import 'package:tenet_pg_portal/features/visitor/presentation/visitor_register_screen.dart';

class MockVisitorRepository extends Mock implements VisitorRepository {}

class TestAuthNotifier extends StateNotifier<AuthState>
    implements AuthNotifier {
  TestAuthNotifier(
    super.initialState, {
    this.onEnsureTenantId,
  });

  final Future<String?> Function()? onEnsureTenantId;

  @override
  Future<void> restore() async {}

  @override
  Future<void> login(String email, String password) async {}

  @override
  Future<void> refreshUser() async {}

  @override
  Future<String?> ensureTenantId() {
    if (onEnsureTenantId != null) return onEnsureTenantId!();
    return Future.value(state.user?.tenantId);
  }

  @override
  Future<void> logout() async {}
}

const _tenantUser = AppUser(
  id: 'u-1',
  name: 'Rahul Sharma',
  email: 'rahul@example.com',
  phone: '+910000000012',
  role: AppRole.tenant,
  isActive: true,
  tenantId: 'tenant-1',
);

Widget _buildRegisterApp({
  required MockVisitorRepository repo,
  required TestAuthNotifier authNotifier,
}) {
  final router = GoRouter(
    initialLocation: '/visitor/register',
    routes: [
      GoRoute(
        path: '/visitor',
        builder: (_, __) => const Scaffold(body: Text('Visitor Home Route')),
      ),
      GoRoute(
        path: '/visitor/register',
        builder: (_, __) => const Scaffold(body: VisitorRegisterScreen()),
      ),
      GoRoute(
        path: '/visitor/status',
        builder: (_, state) => Scaffold(
          body: Text('Status Route: ${state.uri.queryParameters['id']}'),
        ),
      ),
    ],
  );

  return ProviderScope(
    overrides: [
      visitorRepositoryProvider.overrideWithValue(repo),
      authProvider.overrideWith((_) => authNotifier),
    ],
    child: MaterialApp.router(
      theme: AppTheme.light(),
      routerConfig: router,
    ),
  );
}

Future<void> _fillValidForm(
  WidgetTester tester, {
  String name = 'Ananya Verma',
  String phone = '0000000001',
  String purpose = 'Family visit',
}) async {
  await tester.enterText(
    find.widgetWithText(TextFormField, 'Visitor name'),
    name,
  );
  await tester.enterText(
    find.widgetWithText(TextFormField, 'Phone'),
    phone,
  );
  await tester.enterText(
    find.widgetWithText(TextFormField, 'Purpose'),
    purpose,
  );
}

void main() {
  late MockVisitorRepository repo;

  setUp(() {
    repo = MockVisitorRepository();
    // Fixtures use the clearly invalid demo phone range; accept it only in demo mode.
    RegionalProfile.active = RegionalProfile.fromJson({'demoMode': true});
  });

  tearDown(() {
    RegionalProfile.active = RegionalProfile.defaultProfile;
  });

  testWidgets('validates required form fields before submitting',
      (tester) async {
    final auth = TestAuthNotifier(
      const AuthState(user: _tenantUser, isLoading: false),
    );
    await tester.pumpWidget(_buildRegisterApp(repo: repo, authNotifier: auth));
    await tester.pumpAndSettle();

    await tester.tap(find.widgetWithText(FilledButton, 'Register visitor'));
    await tester.pumpAndSettle();

    expect(find.text('Name required (min 2)'), findsOneWidget);
    expect(find.text(RegionalProfile.active.phoneErrorMessage), findsOneWidget);
    expect(find.text('Purpose required'), findsOneWidget);
    verifyNever(
      () => repo.createVisitor(
        tenantId: any(named: 'tenantId'),
        visitorName: any(named: 'visitorName'),
        visitorPhone: any(named: 'visitorPhone'),
        purpose: any(named: 'purpose'),
        expectedArrival: any(named: 'expectedArrival'),
      ),
    );
  });

  testWidgets('normalizes 10-digit Indian phone numbers and navigates to status',
      (tester) async {
    final auth = TestAuthNotifier(
      const AuthState(user: _tenantUser, isLoading: false),
    );
    when(
      () => repo.createVisitor(
        tenantId: 'tenant-1',
        visitorName: 'Ananya Verma',
        visitorPhone: '+910000000001',
        purpose: 'Family visit',
        expectedArrival: any(named: 'expectedArrival'),
      ),
    ).thenAnswer((_) async => {'_id': 'v-created-1'});

    await tester.pumpWidget(_buildRegisterApp(repo: repo, authNotifier: auth));
    await tester.pumpAndSettle();

    await _fillValidForm(tester, phone: '0000000001');
    await tester.tap(find.widgetWithText(FilledButton, 'Register visitor'));
    await tester.pumpAndSettle();

    verify(
      () => repo.createVisitor(
        tenantId: 'tenant-1',
        visitorName: 'Ananya Verma',
        visitorPhone: '+910000000001',
        purpose: 'Family visit',
        expectedArrival: any(named: 'expectedArrival'),
      ),
    ).called(1);
    expect(find.text('Status Route: v-created-1'), findsOneWidget);

    await tester.pump(const Duration(seconds: 4));
    await tester.pumpAndSettle();
  });

  testWidgets('normalizes 91-prefixed Indian phone numbers', (tester) async {
    final auth = TestAuthNotifier(
      const AuthState(user: _tenantUser, isLoading: false),
    );
    when(
      () => repo.createVisitor(
        tenantId: 'tenant-1',
        visitorName: 'Ananya Verma',
        visitorPhone: '+910000000001',
        purpose: 'Family visit',
        expectedArrival: any(named: 'expectedArrival'),
      ),
    ).thenAnswer((_) async => {'_id': 'v-created-2'});

    await tester.pumpWidget(_buildRegisterApp(repo: repo, authNotifier: auth));
    await tester.pumpAndSettle();

    await _fillValidForm(tester, phone: '+91 00000-00001');
    await tester.tap(find.widgetWithText(FilledButton, 'Register visitor'));
    await tester.pumpAndSettle();

    verify(
      () => repo.createVisitor(
        tenantId: 'tenant-1',
        visitorName: 'Ananya Verma',
        visitorPhone: '+910000000001',
        purpose: 'Family visit',
        expectedArrival: any(named: 'expectedArrival'),
      ),
    ).called(1);

    await tester.pump(const Duration(seconds: 4));
    await tester.pumpAndSettle();
  });

  testWidgets('shows feature-disabled error message on ApiException',
      (tester) async {
    final auth = TestAuthNotifier(
      const AuthState(user: _tenantUser, isLoading: false),
    );
    when(
      () => repo.createVisitor(
        tenantId: any(named: 'tenantId'),
        visitorName: any(named: 'visitorName'),
        visitorPhone: any(named: 'visitorPhone'),
        purpose: any(named: 'purpose'),
        expectedArrival: any(named: 'expectedArrival'),
      ),
    ).thenThrow(
      ApiException(
        message: 'Disabled',
        code: 'FEATURE_DISABLED',
        statusCode: 403,
      ),
    );

    await tester.pumpWidget(_buildRegisterApp(repo: repo, authNotifier: auth));
    await tester.pumpAndSettle();

    await _fillValidForm(tester);
    await tester.tap(find.widgetWithText(FilledButton, 'Register visitor'));
    await tester.pumpAndSettle();

    expect(
      find.text('Visitor management is not enabled. Contact your PG manager.'),
      findsOneWidget,
    );
  });

  testWidgets(
      'unmounting while ensureTenantId is pending causes zero setState errors',
      (tester) async {
    final completer = Completer<String?>();
    final auth = TestAuthNotifier(
      const AuthState(user: _tenantUser, isLoading: false),
      onEnsureTenantId: () => completer.future,
    );

    await tester.pumpWidget(_buildRegisterApp(repo: repo, authNotifier: auth));
    await tester.pumpAndSettle();

    await _fillValidForm(tester);
    await tester.tap(find.widgetWithText(FilledButton, 'Register visitor'));
    await tester.pump();

    // Unmount screen before ensureTenantId resolves.
    await tester.pumpWidget(const MaterialApp(home: SizedBox.shrink()));
    completer.complete(null);
    await tester.pumpAndSettle();

    expect(tester.takeException(), isNull);
  });

  testWidgets(
      'unmounting while createVisitor fails causes zero setState errors',
      (tester) async {
    final completer = Completer<Map<String, dynamic>>();
    final auth = TestAuthNotifier(
      const AuthState(user: _tenantUser, isLoading: false),
    );
    when(
      () => repo.createVisitor(
        tenantId: any(named: 'tenantId'),
        visitorName: any(named: 'visitorName'),
        visitorPhone: any(named: 'visitorPhone'),
        purpose: any(named: 'purpose'),
        expectedArrival: any(named: 'expectedArrival'),
      ),
    ).thenAnswer((_) => completer.future);

    await tester.pumpWidget(_buildRegisterApp(repo: repo, authNotifier: auth));
    await tester.pumpAndSettle();

    await _fillValidForm(tester);
    await tester.tap(find.widgetWithText(FilledButton, 'Register visitor'));
    await tester.pump();

    // Unmount screen before createVisitor errors.
    await tester.pumpWidget(const MaterialApp(home: SizedBox.shrink()));
    completer.completeError(
      ApiException(message: 'Server failed', statusCode: 500),
    );
    await tester.pumpAndSettle();

    expect(tester.takeException(), isNull);
  });

  testWidgets(
      'unmounting while showTimePicker is open causes zero setState errors',
      (tester) async {
    final showScreen = ValueNotifier<bool>(true);
    addTearDown(showScreen.dispose);

    final auth = TestAuthNotifier(
      const AuthState(user: _tenantUser, isLoading: false),
    );

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          visitorRepositoryProvider.overrideWithValue(repo),
          authProvider.overrideWith((_) => auth),
        ],
        child: MaterialApp(
          theme: AppTheme.light(),
          home: Scaffold(
            body: ValueListenableBuilder<bool>(
              valueListenable: showScreen,
              builder: (_, visible, __) => visible
                  ? const VisitorRegisterScreen()
                  : const SizedBox.shrink(),
            ),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();

    // Open date picker and confirm.
    await tester.tap(find.byIcon(Icons.event));
    await tester.pumpAndSettle();
    await tester.tap(find.text('OK'));
    await tester.pumpAndSettle();

    // Now time picker is open on root navigator. Unmount VisitorRegisterScreen
    // before confirming the time picker.
    showScreen.value = false;
    await tester.pump();

    await tester.tap(find.text('OK'));
    await tester.pumpAndSettle();

    expect(tester.takeException(), isNull);
  });
}
