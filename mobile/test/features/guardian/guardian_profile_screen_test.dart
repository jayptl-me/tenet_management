import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:mocktail/mocktail.dart';
import 'package:tenet_pg_portal/core/models/user.dart';
import 'package:tenet_pg_portal/core/network/api_exception.dart';
import 'package:tenet_pg_portal/features/auth/data/auth_repository.dart';
import 'package:tenet_pg_portal/features/auth/providers/auth_provider.dart';
import 'package:tenet_pg_portal/features/guardian/data/guardian_repository.dart';
import 'package:tenet_pg_portal/features/guardian/presentation/guardian_profile_screen.dart';
import 'package:tenet_pg_portal/features/guardian/presentation/ward_screen.dart';
import 'package:tenet_pg_portal/features/shared/widgets/portal_widgets.dart';

class _MockGuardianRepository extends Mock implements GuardianRepository {}

class _MockAuthRepository extends Mock implements AuthRepository {}

class _AuthNotifierMock extends StateNotifier<AuthState>
    implements AuthNotifier {
  _AuthNotifierMock(super.initialState);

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
  late _MockGuardianRepository guardianRepo;
  late _MockAuthRepository authRepo;
  late _AuthNotifierMock authNotifier;

  setUp(() {
    guardianRepo = _MockGuardianRepository();
    authRepo = _MockAuthRepository();
    authNotifier = _AuthNotifierMock(
      const AuthState(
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
    );

    when(() => guardianRepo.ward()).thenAnswer((_) async => {
          'name': 'Rajesh Sharma',
          'email': 'guardian@example.com',
          'phone': '+910000000003',
          'relation': 'father',
          'isEmergencyContact': true,
          'tenant': {
            'user': {'name': 'Rahul Sharma'},
            'room': {'roomNumber': 'R02'},
          },
        });
  });

  Widget buildSubject() {
    final router = GoRouter(
      initialLocation: '/guardian/profile',
      routes: [
        GoRoute(
          path: '/guardian/profile',
          builder: (_, __) => const GuardianProfileScreen(),
        ),
        GoRoute(
          path: '/login',
          builder: (_, __) => const Scaffold(body: Text('Login Screen')),
        ),
      ],
    );

    return ProviderScope(
      overrides: [
        guardianRepositoryProvider.overrideWithValue(guardianRepo),
        authRepositoryProvider.overrideWithValue(authRepo),
        authProvider.overrideWith((ref) => authNotifier),
      ],
      child: MaterialApp.router(routerConfig: router),
    );
  }

  testWidgets('renders guardian profile and linked ward details', (
    tester,
  ) async {
    await tester.pumpWidget(buildSubject());
    await tester.pumpAndSettle();

    expect(find.text('Guardian Profile'), findsOneWidget);
    expect(find.text('Rajesh Sharma'), findsOneWidget);
    expect(find.text('guardian@example.com'), findsOneWidget);
    expect(find.text('Father'), findsOneWidget);
    expect(find.text('+910000000003'), findsOneWidget);
    expect(find.text('Rahul Sharma (Room R02)'), findsOneWidget);
    expect(find.text('Emergency contact'), findsOneWidget);
  });

  testWidgets('shows ErrorBanner with Retry when loading ward profile fails', (
    tester,
  ) async {
    var calls = 0;
    when(() => guardianRepo.ward()).thenAnswer((_) async {
      calls++;
      if (calls == 1) {
        throw ApiException(message: 'Unable to load profile');
      }
      return {
        'name': 'Rajesh Sharma',
        'email': 'guardian@example.com',
        'relation': 'father',
        'tenant': {
          'user': {'name': 'Rahul Sharma'},
          'room': {'roomNumber': 'R02'},
        },
      };
    });

    await tester.pumpWidget(buildSubject());
    await tester.pumpAndSettle();

    expect(find.byType(ErrorBanner), findsOneWidget);
    expect(find.text('Unable to load profile'), findsOneWidget);

    await tester.tap(find.text('Retry'));
    await tester.pumpAndSettle();

    expect(calls, 2);
    expect(find.byType(ErrorBanner), findsNothing);
  });

  testWidgets('validates password form fields before submitting', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(800, 1200);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);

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
    await tester.enterText(fields.at(1), 'NewPass123');
    await tester.enterText(fields.at(2), 'DifferentPass');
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

  testWidgets('submits valid password change, logs out, and navigates to login',
      (tester) async {
    tester.view.physicalSize = const Size(800, 1200);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);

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
    await tester.pumpAndSettle();

    verify(
      () => authRepo.changePassword(
        currentPassword: 'OldPass123',
        newPassword: 'NewPass123',
      ),
    ).called(1);
    expect(authNotifier.logoutCalled, isTrue);
    expect(find.text('Login Screen'), findsOneWidget);
  });
}
