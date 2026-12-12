import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:mocktail/mocktail.dart';
import 'package:tenet_pg_portal/core/models/user.dart';
import 'package:tenet_pg_portal/core/router/app_router.dart';
import 'package:tenet_pg_portal/features/auth/data/auth_repository.dart';
import 'package:tenet_pg_portal/features/auth/presentation/login_screen.dart';
import 'package:tenet_pg_portal/features/auth/presentation/splash_screen.dart';
import 'package:tenet_pg_portal/features/auth/providers/auth_provider.dart';

class _MockAuthRepository extends Mock implements AuthRepository {}

class _MockBuildContext extends Mock implements BuildContext {}

class _MockGoRouterState extends Mock implements GoRouterState {}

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

AppUser _user(AppRole role) => AppUser(
      id: 'u-${role.apiValue}',
      name: 'Test ${role.apiValue}',
      email: '${role.apiValue}@example.com',
      phone: '9999999999',
      role: role,
      isActive: true,
    );

void main() {
  late _MockBuildContext mockContext;

  setUp(() {
    mockContext = _MockBuildContext();
  });

  String? evaluateRedirect({
    required AuthState authState,
    required String location,
  }) {
    final notifier = _TestAuthNotifier(authState);
    final container = ProviderContainer(
      overrides: [authProvider.overrideWith((ref) => notifier)],
    );
    addTearDown(container.dispose);

    final router = container.read(goRouterProvider);
    final state = _MockGoRouterState();
    when(() => state.matchedLocation).thenReturn(location);

    final result = router.configuration.topRedirect(mockContext, state);
    return result as String?;
  }

  group('goRouterProvider redirect rules', () {
    group('while auth is loading', () {
      test('preserves / while restoring session', () {
        expect(
          evaluateRedirect(
            authState: const AuthState(isLoading: true),
            location: '/',
          ),
          isNull,
        );
      });

      test('preserves deep links while restoring session', () {
        expect(
          evaluateRedirect(
            authState: const AuthState(isLoading: true),
            location: '/tenant/invoices',
          ),
          isNull,
        );
        expect(
          evaluateRedirect(
            authState: const AuthState(isLoading: true),
            location: '/guardian/leaves',
          ),
          isNull,
        );
      });
    });

    group('when unauthenticated', () {
      const unauthed = AuthState(isLoading: false);

      test('redirects / to /login', () {
        expect(
          evaluateRedirect(authState: unauthed, location: '/'),
          '/login',
        );
      });

      test('keeps /login unredirected', () {
        expect(
          evaluateRedirect(authState: unauthed, location: '/login'),
          isNull,
        );
      });

      test('redirects protected routes to /login', () {
        for (final path in [
          '/tenant',
          '/tenant/invoices',
          '/guardian',
          '/guardian/attendance',
          '/visitor',
          '/visitor/register',
        ]) {
          expect(
            evaluateRedirect(authState: unauthed, location: path),
            '/login',
            reason: 'Expected $path to redirect to /login',
          );
        }
      });
    });

    group('when authenticated as unsupported role', () {
      for (final role in [AppRole.admin, AppRole.unknown]) {
        test('rejects ${role.apiValue} on / and protected routes to /login',
            () {
          final authState = AuthState(user: _user(role), isLoading: false);
          for (final path in ['/', '/tenant', '/guardian', '/visitor']) {
            expect(
              evaluateRedirect(authState: authState, location: path),
              '/login',
              reason: 'Expected ${role.apiValue} on $path to redirect to /login',
            );
          }
        });

        test('keeps ${role.apiValue} on /login without redirect loop', () {
          final authState = AuthState(user: _user(role), isLoading: false);
          expect(
            evaluateRedirect(authState: authState, location: '/login'),
            isNull,
          );
        });
      }
    });

    group('when authenticated as tenant', () {
      final tenantState =
          AuthState(user: _user(AppRole.tenant), isLoading: false);

      test('redirects / and /login to /tenant', () {
        expect(
          evaluateRedirect(authState: tenantState, location: '/'),
          '/tenant',
        );
        expect(
          evaluateRedirect(authState: tenantState, location: '/login'),
          '/tenant',
        );
      });

      test('allows /tenant and /visitor routes', () {
        for (final path in [
          '/tenant',
          '/tenant/invoices',
          '/tenant/payments',
          '/visitor',
          '/visitor/register',
          '/visitor/status',
        ]) {
          expect(
            evaluateRedirect(authState: tenantState, location: path),
            isNull,
            reason: 'Expected tenant to be allowed on $path',
          );
        }
      });

      test('redirects /guardian routes to /tenant', () {
        for (final path in [
          '/guardian',
          '/guardian/attendance',
          '/guardian/leaves',
        ]) {
          expect(
            evaluateRedirect(authState: tenantState, location: path),
            '/tenant',
            reason: 'Expected tenant on $path to redirect to /tenant',
          );
        }
      });
    });

    group('when authenticated as guardian', () {
      final guardianState =
          AuthState(user: _user(AppRole.guardian), isLoading: false);

      test('redirects / and /login to /guardian', () {
        expect(
          evaluateRedirect(authState: guardianState, location: '/'),
          '/guardian',
        );
        expect(
          evaluateRedirect(authState: guardianState, location: '/login'),
          '/guardian',
        );
      });

      test('allows /guardian routes', () {
        for (final path in [
          '/guardian',
          '/guardian/attendance',
          '/guardian/leaves',
          '/guardian/notices',
          '/guardian/profile',
        ]) {
          expect(
            evaluateRedirect(authState: guardianState, location: path),
            isNull,
            reason: 'Expected guardian to be allowed on $path',
          );
        }
      });

      test('redirects /tenant and /visitor routes to /guardian', () {
        for (final path in [
          '/tenant',
          '/tenant/invoices',
          '/visitor',
          '/visitor/register',
        ]) {
          expect(
            evaluateRedirect(authState: guardianState, location: path),
            '/guardian',
            reason: 'Expected guardian on $path to redirect to /guardian',
          );
        }
      });
    });
  });

  testWidgets(
      'goRouterProvider transitions from SplashScreen to LoginScreen when restore finishes unauthenticated',
      (tester) async {
    final notifier = _TestAuthNotifier(const AuthState(isLoading: true));

    await tester.pumpWidget(
      ProviderScope(
        overrides: [authProvider.overrideWith((ref) => notifier)],
        child: Consumer(
          builder: (context, ref, _) {
            final router = ref.watch(goRouterProvider);
            return MaterialApp.router(routerConfig: router);
          },
        ),
      ),
    );
    await tester.pump();
    expect(find.byType(SplashScreen), findsOneWidget);

    notifier.setAuthState(const AuthState(isLoading: false));
    await tester.pumpAndSettle();

    expect(find.byType(LoginScreen), findsOneWidget);
    expect(find.byType(SplashScreen), findsNothing);
  });
}
