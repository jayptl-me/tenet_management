import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:mocktail/mocktail.dart';
import 'package:tenet_pg_portal/core/models/user.dart';
import 'package:tenet_pg_portal/features/auth/data/auth_repository.dart';
import 'package:tenet_pg_portal/features/auth/presentation/splash_screen.dart';
import 'package:tenet_pg_portal/features/auth/providers/auth_provider.dart';

class _MockAuthRepository extends Mock implements AuthRepository {}

class _TestAuthNotifier extends AuthNotifier {
  _TestAuthNotifier(AuthState initial) : super(_MockAuthRepository()) {
    state = initial;
  }

  @override
  Future<void> restore() async {}

  void setAuthState(AuthState next) {
    state = next;
  }
}

class _RefreshNotifier extends ChangeNotifier {
  void ping() => notifyListeners();
}

const _tenantUser = AppUser(
  id: 'u-1',
  name: 'Aarav',
  email: 'aarav@example.com',
  phone: '9999999999',
  role: AppRole.tenant,
  isActive: true,
);

void main() {
  testWidgets('SplashScreen renders loading brand and progress indicator',
      (tester) async {
    final notifier = _TestAuthNotifier(const AuthState(isLoading: true));

    await tester.pumpWidget(
      ProviderScope(
        overrides: [authProvider.overrideWith((ref) => notifier)],
        child: const MaterialApp(
          home: SplashScreen(),
        ),
      ),
    );
    await tester.pump();

    expect(find.text('T'), findsOneWidget);
    expect(find.text('Tenet Resident Portal'), findsOneWidget);
    expect(find.text('Restoring your secure session'), findsOneWidget);
    expect(find.byType(LinearProgressIndicator), findsOneWidget);
  });

  testWidgets(
      'SplashScreen does not schedule imperative navigation when unauthenticated without GoRouter',
      (tester) async {
    final notifier = _TestAuthNotifier(const AuthState(isLoading: false));

    await tester.pumpWidget(
      ProviderScope(
        overrides: [authProvider.overrideWith((ref) => notifier)],
        child: const MaterialApp(
          home: SplashScreen(),
        ),
      ),
    );
    await tester.pump();

    expect(tester.takeException(), isNull);
    expect(find.byType(SplashScreen), findsOneWidget);
  });

  testWidgets(
      'SplashScreen unmounts cleanly when removed before a post-frame callback would run',
      (tester) async {
    final notifier = _TestAuthNotifier(const AuthState(isLoading: true));
    final showSplash = ValueNotifier<bool>(true);
    addTearDown(showSplash.dispose);

    final router = GoRouter(
      initialLocation: '/',
      routes: [
        GoRoute(
          path: '/',
          builder: (_, __) => ValueListenableBuilder<bool>(
            valueListenable: showSplash,
            builder: (_, visible, __) => visible
                ? const SplashScreen()
                : const Scaffold(body: Text('Unmounted')),
          ),
        ),
        GoRoute(
          path: '/login',
          builder: (_, __) => const Scaffold(body: Text('Login Placeholder')),
        ),
      ],
    );
    addTearDown(router.dispose);

    await tester.pumpWidget(
      ProviderScope(
        overrides: [authProvider.overrideWith((ref) => notifier)],
        child: MaterialApp.router(routerConfig: router),
      ),
    );
    await tester.pump();
    expect(find.byType(SplashScreen), findsOneWidget);

    // Queue a post-frame callback that unmounts SplashScreen synchronously
    // before any callback scheduled during SplashScreen.build can run.
    WidgetsBinding.instance.addPostFrameCallback((_) {
      showSplash.value = false;
      final owner = WidgetsBinding.instance.buildOwner;
      if (owner != null) {
        final root = WidgetsBinding.instance.rootElement;
        if (root != null) {
          owner.buildScope(root);
          owner.finalizeTree();
        }
      }
    });

    notifier.setAuthState(const AuthState(isLoading: false));
    await tester.pump();

    expect(tester.takeException(), isNull);
    expect(find.byType(SplashScreen), findsNothing);
  });

  testWidgets(
      'SplashScreen unmounts cleanly without exceptions during rapid auth state transitions',
      (tester) async {
    final notifier = _TestAuthNotifier(const AuthState(isLoading: true));
    final refresh = _RefreshNotifier();
    addTearDown(refresh.dispose);

    final router = GoRouter(
      initialLocation: '/',
      refreshListenable: refresh,
      redirect: (context, state) {
        final auth = notifier.state;
        if (auth.isLoading) return null;
        if (!auth.isAuthenticated) {
          return state.matchedLocation == '/login' ? null : '/login';
        }
        return state.matchedLocation == '/tenant' ? null : '/tenant';
      },
      routes: [
        GoRoute(path: '/', builder: (_, __) => const SplashScreen()),
        GoRoute(
          path: '/login',
          builder: (_, __) => const Scaffold(body: Text('Login Placeholder')),
        ),
        GoRoute(
          path: '/tenant',
          builder: (_, __) => const Scaffold(body: Text('Tenant Placeholder')),
        ),
      ],
    );
    addTearDown(router.dispose);

    await tester.pumpWidget(
      ProviderScope(
        overrides: [authProvider.overrideWith((ref) => notifier)],
        child: MaterialApp.router(routerConfig: router),
      ),
    );
    await tester.pump();
    expect(find.byType(SplashScreen), findsOneWidget);

    // Rapidly transition auth state and trigger router redirect.
    notifier.setAuthState(const AuthState(user: _tenantUser, isLoading: false));
    refresh.ping();
    await tester.pumpAndSettle();

    expect(tester.takeException(), isNull);
    expect(find.text('Tenant Placeholder'), findsOneWidget);
    expect(find.byType(SplashScreen), findsNothing);
  });
}
