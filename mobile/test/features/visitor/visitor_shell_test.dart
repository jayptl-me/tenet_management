import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:tenet_pg_portal/core/models/user.dart';
import 'package:tenet_pg_portal/core/theme/app_theme.dart';
import 'package:tenet_pg_portal/features/auth/providers/auth_provider.dart';
import 'package:tenet_pg_portal/features/visitor/presentation/visitor_shell.dart';

class StubAuthNotifier extends StateNotifier<AuthState>
    implements AuthNotifier {
  StubAuthNotifier(super.initialState);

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

Widget _buildShellApp({
  required AuthState authState,
  String initialLocation = '/visitor',
}) {
  final router = GoRouter(
    initialLocation: initialLocation,
    routes: [
      GoRoute(
        path: '/tenant',
        builder: (_, __) => const Scaffold(body: Text('Tenant Portal Home')),
      ),
      GoRoute(
        path: '/login',
        builder: (_, __) => const Scaffold(body: Text('Login Screen')),
      ),
      ShellRoute(
        builder: (_, __, child) => VisitorShell(child: child),
        routes: [
          GoRoute(
            path: '/visitor',
            builder: (_, __) => const Center(child: Text('Visitors Tab Body')),
          ),
          GoRoute(
            path: '/visitor/register',
            builder: (_, __) => const Center(child: Text('Register Tab Body')),
          ),
          GoRoute(
            path: '/visitor/status',
            builder: (_, __) => const Center(child: Text('Status Tab Body')),
          ),
        ],
      ),
    ],
  );

  return ProviderScope(
    overrides: [
      authProvider.overrideWith((_) => StubAuthNotifier(authState)),
    ],
    child: MaterialApp.router(
      theme: AppTheme.light(),
      routerConfig: router,
    ),
  );
}

void main() {
  testWidgets('switches between My visitors, Register, and Status tabs',
      (tester) async {
    tester.view.physicalSize = const Size(600, 900);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);

    await tester.pumpWidget(
      _buildShellApp(
        authState: const AuthState(isLoading: false),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Visitor portal'), findsOneWidget);
    expect(find.text('Visitors Tab Body'), findsOneWidget);
    expect(find.byType(NavigationBar), findsOneWidget);

    await tester.tap(find.text('Register'));
    await tester.pumpAndSettle();
    expect(find.text('Register Tab Body'), findsOneWidget);

    await tester.tap(find.text('Status'));
    await tester.pumpAndSettle();
    expect(find.text('Status Tab Body'), findsOneWidget);

    await tester.tap(find.text('My visitors'));
    await tester.pumpAndSettle();
    expect(find.text('Visitors Tab Body'), findsOneWidget);
  });

  testWidgets('uses NavigationRail on desktop widths', (tester) async {
    tester.view.physicalSize = const Size(1280, 900);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);

    await tester.pumpWidget(
      _buildShellApp(
        authState: const AuthState(isLoading: false),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.byType(NavigationRail), findsOneWidget);
    expect(find.byType(NavigationBar), findsNothing);
  });

  testWidgets('back button routes tenant user to /tenant', (tester) async {
    await tester.pumpWidget(
      _buildShellApp(
        authState: const AuthState(
          user: AppUser(
            id: 'u-1',
            name: 'Rahul Sharma',
            email: 'rahul@example.com',
            phone: '+910000000012',
            role: AppRole.tenant,
            isActive: true,
            tenantId: 't-1',
          ),
          isLoading: false,
        ),
      ),
    );
    await tester.pumpAndSettle();

    await tester.tap(find.byTooltip('Back'));
    await tester.pumpAndSettle();

    expect(find.text('Tenant Portal Home'), findsOneWidget);
  });

  testWidgets('back button routes non-tenant user to /login', (tester) async {
    await tester.pumpWidget(
      _buildShellApp(
        authState: const AuthState(
          user: AppUser(
            id: 'g-1',
            name: 'Rajesh Sharma',
            email: 'guardian@example.com',
            phone: '+910000000003',
            role: AppRole.guardian,
            isActive: true,
          ),
          isLoading: false,
        ),
      ),
    );
    await tester.pumpAndSettle();

    await tester.tap(find.byTooltip('Back'));
    await tester.pumpAndSettle();

    expect(find.text('Login Screen'), findsOneWidget);
  });
}
