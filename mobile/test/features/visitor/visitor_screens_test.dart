import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:mocktail/mocktail.dart';
import 'package:tenet_pg_portal/core/models/user.dart';
import 'package:tenet_pg_portal/core/network/api_exception.dart';
import 'package:tenet_pg_portal/features/auth/providers/auth_provider.dart';
import 'package:tenet_pg_portal/features/shared/widgets/portal_widgets.dart';
import 'package:tenet_pg_portal/features/visitor/data/visitor_repository.dart';
import 'package:tenet_pg_portal/features/visitor/presentation/visitor_home_screen.dart';
import 'package:tenet_pg_portal/features/visitor/presentation/visitor_register_screen.dart';
import 'package:tenet_pg_portal/features/visitor/presentation/visitor_status_screen.dart';

class MockVisitorRepository extends Mock implements VisitorRepository {}

class StubAuthNotifier extends StateNotifier<AuthState> implements AuthNotifier {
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

const _tenantAuthState = AuthState(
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
);

Widget _wrapWithRouter({
  required Widget home,
  required MockVisitorRepository repo,
  AuthState authState = _tenantAuthState,
}) {
  final router = GoRouter(
    initialLocation: '/',
    routes: [
      GoRoute(path: '/', builder: (_, __) => Scaffold(body: home)),
      GoRoute(
        path: '/visitor',
        builder: (_, __) => const Scaffold(body: Text('Visitor Home Route')),
      ),
      GoRoute(
        path: '/visitor/status',
        builder: (_, state) => Scaffold(
          body: Text('Status Route: ${state.uri.queryParameters['id'] ?? ''}'),
        ),
      ),
      GoRoute(
        path: '/visitor/register',
        builder: (_, __) => const Scaffold(body: Text('Register Route')),
      ),
      GoRoute(
        path: '/tenant/visitors',
        builder: (_, __) => const Scaffold(body: Text('All Visitors Route')),
      ),
    ],
  );

  return ProviderScope(
    overrides: [
      visitorRepositoryProvider.overrideWithValue(repo),
      authProvider.overrideWith((_) => StubAuthNotifier(authState)),
    ],
    child: MaterialApp.router(routerConfig: router),
  );
}

void main() {
  late MockVisitorRepository mockRepo;

  setUp(() {
    mockRepo = MockVisitorRepository();
  });

  group('VisitorHomeScreen', () {
    testWidgets('renders empty state when no visitors exist', (tester) async {
      when(() => mockRepo.myVisitors()).thenAnswer((_) async => []);

      await tester.pumpWidget(
        _wrapWithRouter(home: const VisitorHomeScreen(), repo: mockRepo),
      );
      await tester.pumpAndSettle();

      expect(find.text('My visitors'), findsOneWidget);
      expect(
        find.text('No visitors yet. Register one from the next tab.'),
        findsOneWidget,
      );
    });

    testWidgets('renders visitor list cards with status chip', (tester) async {
      when(() => mockRepo.myVisitors()).thenAnswer(
        (_) async => [
          {
            '_id': 'vis-101',
            'visitorName': 'Rohan Mehta',
            'purpose': 'Family visit',
            'status': 'expected',
          },
        ],
      );

      await tester.pumpWidget(
        _wrapWithRouter(home: const VisitorHomeScreen(), repo: mockRepo),
      );
      await tester.pumpAndSettle();

      expect(find.text('Rohan Mehta'), findsOneWidget);
      expect(find.text('Family visit'), findsOneWidget);
      expect(
        find.descendant(
          of: find.byType(StatusChip),
          matching: find.text('expected'),
        ),
        findsOneWidget,
      );
    });

    testWidgets('renders FeatureDisabledWidget on FEATURE_DISABLED error', (tester) async {
      when(() => mockRepo.myVisitors()).thenThrow(
        ApiException(
          message: 'Disabled',
          statusCode: 403,
          code: 'FEATURE_DISABLED',
        ),
      );

      await tester.pumpWidget(
        _wrapWithRouter(home: const VisitorHomeScreen(), repo: mockRepo),
      );
      await tester.pumpAndSettle();

      expect(find.byType(FeatureDisabledWidget), findsOneWidget);
    });
  });

  group('VisitorRegisterScreen', () {
    testWidgets('shows validation errors on empty submission', (tester) async {
      await tester.pumpWidget(
        _wrapWithRouter(home: const VisitorRegisterScreen(), repo: mockRepo),
      );
      await tester.pumpAndSettle();

      await tester.tap(find.widgetWithText(FilledButton, 'Register visitor'));
      await tester.pumpAndSettle();

      expect(find.text('Name required (min 2)'), findsOneWidget);
      expect(find.text('Valid phone required'), findsOneWidget);
    });

    testWidgets('submits normalized visitor payload and navigates to status', (tester) async {
      when(
        () => mockRepo.createVisitor(
          tenantId: any(named: 'tenantId'),
          visitorName: any(named: 'visitorName'),
          visitorPhone: any(named: 'visitorPhone'),
          purpose: any(named: 'purpose'),
          expectedArrival: any(named: 'expectedArrival'),
        ),
      ).thenAnswer((_) async => {'_id': 'vis-new-42', 'status': 'expected'});

      await tester.pumpWidget(
        _wrapWithRouter(home: const VisitorRegisterScreen(), repo: mockRepo),
      );
      await tester.pumpAndSettle();

      await tester.enterText(
        find.widgetWithText(TextFormField, 'Visitor name'),
        'Priya Nair',
      );
      await tester.enterText(
        find.widgetWithText(TextFormField, 'Phone'),
        '9876543210',
      );
      await tester.tap(find.widgetWithText(FilledButton, 'Register visitor'));
      await tester.pumpAndSettle();

      verify(
        () => mockRepo.createVisitor(
          tenantId: 'tenant-100',
          visitorName: 'Priya Nair',
          visitorPhone: '+919876543210',
          purpose: 'visit',
          expectedArrival: any(named: 'expectedArrival'),
        ),
      ).called(1);

      expect(find.text('Status Route: vis-new-42'), findsOneWidget);
    });
  });

  group('VisitorStatusScreen', () {
    testWidgets('loads visitor pass by id and allows marking arrived', (tester) async {
      var currentStatus = 'expected';
      when(() => mockRepo.getById('vis-999123')).thenAnswer(
        (_) async => {
          '_id': 'vis-999123',
          'visitorName': 'Karan Verma',
          'visitorPhone': '+919988776655',
          'purpose': 'Parcel delivery',
          'status': currentStatus,
          'expectedArrival': '2026-06-01T10:00:00.000Z',
        },
      );
      when(() => mockRepo.markArrive('vis-999123')).thenAnswer((_) async {
        currentStatus = 'arrived';
      });

      await tester.pumpWidget(
        _wrapWithRouter(
          home: const VisitorStatusScreen(visitorId: 'vis-999123'),
          repo: mockRepo,
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('DIGITAL VISITOR PASS'), findsOneWidget);
      expect(find.text('Karan Verma'), findsOneWidget);
      expect(
        find.descendant(
          of: find.byType(StatusChip),
          matching: find.text('expected'),
        ),
        findsOneWidget,
      );

      await tester.tap(find.text('Mark arrived'));
      await tester.pumpAndSettle();

      verify(() => mockRepo.markArrive('vis-999123')).called(1);
      expect(
        find.descendant(
          of: find.byType(StatusChip),
          matching: find.text('arrived'),
        ),
        findsOneWidget,
      );
      expect(find.text('Mark departed'), findsOneWidget);
    });
  });
}
