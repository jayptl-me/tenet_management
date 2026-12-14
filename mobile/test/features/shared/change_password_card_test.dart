import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:mocktail/mocktail.dart';
import 'package:tenet_pg_portal/core/models/user.dart';
import 'package:tenet_pg_portal/core/network/api_exception.dart';
import 'package:tenet_pg_portal/features/auth/data/auth_repository.dart';
import 'package:tenet_pg_portal/features/auth/providers/auth_provider.dart';
import 'package:tenet_pg_portal/features/shared/widgets/change_password_card.dart';
import 'package:tenet_pg_portal/features/shared/widgets/portal_widgets.dart';

class _MockAuthRepository extends Mock implements AuthRepository {}

class _MockAuthNotifier extends StateNotifier<AuthState>
    implements AuthNotifier {
  _MockAuthNotifier(super.initialState);

  bool logoutCalled = false;

  @override
  Future<void> restore() async {}

  @override
  Future<void> login(String email, String password) async {}

  @override
  Future<void> refreshUser() async {}

  @override
  Future<String?> ensureTenantId() async => state.user?.tenantId;

  @override
  Future<void> logout() async {
    logoutCalled = true;
  }
}

void main() {
  late _MockAuthRepository authRepo;
  late _MockAuthNotifier authNotifier;

  setUp(() {
    authRepo = _MockAuthRepository();
    authNotifier = _MockAuthNotifier(
      const AuthState(
        user: AppUser(
          id: 'u-1',
          name: 'Test User',
          email: 'user@pg.com',
          phone: '+919876543210',
          role: AppRole.tenant,
          isActive: true,
        ),
        isLoading: false,
      ),
    );
  });

  Widget buildSubject({Widget? card}) {
    final router = GoRouter(
      initialLocation: '/profile',
      routes: [
        GoRoute(
          path: '/profile',
          builder: (_, __) => Scaffold(
            body: SingleChildScrollView(
              padding: const EdgeInsets.all(16),
              child: card ?? const ChangePasswordCard(),
            ),
          ),
        ),
        GoRoute(
          path: '/login',
          builder: (_, __) => const Scaffold(body: Text('Login Screen')),
        ),
      ],
    );

    return ProviderScope(
      overrides: [
        authRepositoryProvider.overrideWithValue(authRepo),
        authProvider.overrideWith((ref) => authNotifier),
      ],
      child: MaterialApp.router(routerConfig: router),
    );
  }

  testWidgets('validates current, new, and confirmation password fields', (
    tester,
  ) async {
    await tester.pumpWidget(buildSubject());
    await tester.pumpAndSettle();

    await tester.tap(find.text('Update password'));
    await tester.pumpAndSettle();

    expect(find.text('Current password is required'), findsOneWidget);
    expect(
      find.text('New password must be at least 8 characters'),
      findsOneWidget,
    );

    final fields = find.byType(TextFormField);
    await tester.enterText(fields.at(0), 'OldPass123');
    await tester.enterText(fields.at(1), 'short');
    await tester.enterText(fields.at(2), 'short');
    await tester.tap(find.text('Update password'));
    await tester.pumpAndSettle();

    expect(
      find.text('New password must be at least 8 characters'),
      findsOneWidget,
    );

    await tester.enterText(fields.at(1), 'NewPass123');
    await tester.enterText(fields.at(2), 'Mismatch123');
    await tester.tap(find.text('Update password'));
    await tester.pumpAndSettle();

    expect(find.text('Passwords do not match'), findsOneWidget);
    verifyNever(
      () => authRepo.changePassword(
        currentPassword: any(named: 'currentPassword'),
        newPassword: any(named: 'newPassword'),
      ),
    );
  });

  testWidgets('toggles password visibility for all three fields', (
    tester,
  ) async {
    await tester.pumpWidget(buildSubject());
    await tester.pumpAndSettle();

    expect(find.byTooltip('Show password'), findsNWidgets(3));
    expect(find.byTooltip('Hide password'), findsNothing);

    await tester.tap(find.byTooltip('Show password').first);
    await tester.pump();
    expect(find.byTooltip('Hide password'), findsOneWidget);
    expect(find.byTooltip('Show password'), findsNWidgets(2));

    await tester.tap(find.byTooltip('Hide password'));
    await tester.pump();
    expect(find.byTooltip('Show password'), findsNWidgets(3));
  });

  testWidgets('shows loading indicator and disables submit while in flight', (
    tester,
  ) async {
    final completer = Completer<void>();
    when(
      () => authRepo.changePassword(
        currentPassword: any(named: 'currentPassword'),
        newPassword: any(named: 'newPassword'),
      ),
    ).thenAnswer((_) => completer.future);

    await tester.pumpWidget(buildSubject());
    await tester.pumpAndSettle();

    final fields = find.byType(TextFormField);
    await tester.enterText(fields.at(0), 'OldPass123');
    await tester.enterText(fields.at(1), 'NewPass123');
    await tester.enterText(fields.at(2), 'NewPass123');
    await tester.tap(find.text('Update password'));
    await tester.pump();

    expect(find.byType(CircularProgressIndicator), findsOneWidget);
    final button = tester.widget<FilledButton>(find.byType(FilledButton));
    expect(button.onPressed, isNull);

    completer.complete();
    await tester.pumpAndSettle();
  });

  testWidgets('displays ErrorBanner when API returns an ApiException', (
    tester,
  ) async {
    when(
      () => authRepo.changePassword(
        currentPassword: any(named: 'currentPassword'),
        newPassword: any(named: 'newPassword'),
      ),
    ).thenThrow(ApiException(message: 'Current password is incorrect'));

    await tester.pumpWidget(buildSubject());
    await tester.pumpAndSettle();

    final fields = find.byType(TextFormField);
    await tester.enterText(fields.at(0), 'WrongPass1');
    await tester.enterText(fields.at(1), 'NewPass123');
    await tester.enterText(fields.at(2), 'NewPass123');
    await tester.tap(find.text('Update password'));
    await tester.pumpAndSettle();

    expect(find.byType(ErrorBanner), findsOneWidget);
    expect(find.text('Current password is incorrect'), findsOneWidget);
    expect(authNotifier.logoutCalled, isFalse);
    expect(find.text('Login Screen'), findsNothing);
  });

  testWidgets(
      'clears inputs, logs out, shows success toast, and navigates to /login', (
    tester,
  ) async {
    when(
      () => authRepo.changePassword(
        currentPassword: any(named: 'currentPassword'),
        newPassword: any(named: 'newPassword'),
      ),
    ).thenAnswer((_) async {});

    await tester.pumpWidget(buildSubject());
    await tester.pumpAndSettle();

    final fields = find.byType(TextFormField);
    await tester.enterText(fields.at(0), 'OldPass123');
    await tester.enterText(fields.at(1), 'NewPass123');
    await tester.enterText(fields.at(2), 'NewPass123');
    await tester.tap(find.text('Update password'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 50));

    verify(
      () => authRepo.changePassword(
        currentPassword: 'OldPass123',
        newPassword: 'NewPass123',
      ),
    ).called(1);
    expect(authNotifier.logoutCalled, isTrue);
    expect(
      find.text(
        'Password changed. Please sign in again with your new password.',
      ),
      findsOneWidget,
    );

    await tester.pumpAndSettle();
    expect(find.text('Login Screen'), findsOneWidget);
  });

  testWidgets('disposes controllers cleanly when unmounted', (tester) async {
    final completer = Completer<void>();
    when(
      () => authRepo.changePassword(
        currentPassword: any(named: 'currentPassword'),
        newPassword: any(named: 'newPassword'),
      ),
    ).thenAnswer((_) => completer.future);

    await tester.pumpWidget(buildSubject());
    await tester.pumpAndSettle();

    final fields = find.byType(TextFormField);
    await tester.enterText(fields.at(0), 'OldPass123');
    await tester.enterText(fields.at(1), 'NewPass123');
    await tester.enterText(fields.at(2), 'NewPass123');
    await tester.tap(find.text('Update password'));
    await tester.pump();

    // Unmount while request is in flight and complete afterwards.
    await tester.pumpWidget(const MaterialApp(home: Scaffold()));
    completer.complete();
    await tester.pumpAndSettle();

    expect(tester.takeException(), isNull);
  });
}
