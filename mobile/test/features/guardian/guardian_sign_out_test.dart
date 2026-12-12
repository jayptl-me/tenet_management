import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:tenet_pg_portal/features/auth/providers/auth_provider.dart';
import 'package:tenet_pg_portal/features/guardian/presentation/guardian_sign_out.dart';

class _RecordingAuthNotifier extends StateNotifier<AuthState>
    implements AuthNotifier {
  _RecordingAuthNotifier() : super(const AuthState(isLoading: false));

  int logoutCalls = 0;

  @override
  Future<void> restore() async {}

  @override
  Future<void> login(String email, String password) async {}

  @override
  Future<void> refreshUser() async {}

  @override
  Future<String?> ensureTenantId() async => null;

  @override
  Future<void> logout() async {
    logoutCalls += 1;
  }
}

void main() {
  Widget buildRouterApp(_RecordingAuthNotifier notifier) {
    final router = GoRouter(
      initialLocation: '/guardian',
      routes: [
        GoRoute(
          path: '/guardian',
          builder: (context, state) => Scaffold(
            body: Consumer(
              builder: (context, ref, _) => Center(
                child: ElevatedButton(
                  onPressed: () => confirmGuardianSignOut(context, ref),
                  child: const Text('Trigger sign out'),
                ),
              ),
            ),
          ),
        ),
        GoRoute(
          path: '/login',
          builder: (context, state) => const Scaffold(
            body: Center(child: Text('Login screen')),
          ),
        ),
      ],
    );

    return ProviderScope(
      overrides: [
        authProvider.overrideWith((ref) => notifier),
      ],
      child: MaterialApp.router(routerConfig: router),
    );
  }

  testWidgets('Cancel dismisses dialog without logging out or navigating',
      (tester) async {
    final notifier = _RecordingAuthNotifier();
    await tester.pumpWidget(buildRouterApp(notifier));

    await tester.tap(find.text('Trigger sign out'));
    await tester.pumpAndSettle();

    expect(find.text('Sign out?'), findsOneWidget);
    expect(
      find.text('Are you sure you want to sign out of the guardian portal?'),
      findsOneWidget,
    );
    expect(find.text('Cancel'), findsOneWidget);
    expect(find.text('Sign out'), findsOneWidget);

    await tester.tap(find.text('Cancel'));
    await tester.pumpAndSettle();

    expect(find.byType(AlertDialog), findsNothing);
    expect(notifier.logoutCalls, 0);
    expect(find.text('Login screen'), findsNothing);
  });

  testWidgets('Sign out logs out and redirects to /login', (tester) async {
    final notifier = _RecordingAuthNotifier();
    await tester.pumpWidget(buildRouterApp(notifier));

    await tester.tap(find.text('Trigger sign out'));
    await tester.pumpAndSettle();

    await tester.tap(find.text('Sign out'));
    await tester.pumpAndSettle();

    expect(notifier.logoutCalls, 1);
    expect(find.text('Login screen'), findsOneWidget);
  });
}
