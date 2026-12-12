import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:mocktail/mocktail.dart';
import 'package:tenet_pg_portal/core/network/api_exception.dart';
import 'package:tenet_pg_portal/core/theme/app_theme.dart';
import 'package:tenet_pg_portal/features/visitor/data/visitor_repository.dart';
import 'package:tenet_pg_portal/features/visitor/presentation/visitor_home_screen.dart';

class MockVisitorRepository extends Mock implements VisitorRepository {}

Widget _buildHomeApp(MockVisitorRepository repo) {
  final router = GoRouter(
    initialLocation: '/visitor',
    routes: [
      GoRoute(
        path: '/visitor',
        builder: (_, __) => const Scaffold(body: VisitorHomeScreen()),
      ),
      GoRoute(
        path: '/visitor/register',
        builder: (_, __) => const Scaffold(body: Text('Register Screen')),
      ),
      GoRoute(
        path: '/visitor/status',
        builder: (_, state) => Scaffold(
          body: Text('Status Screen: ${state.uri.queryParameters['id']}'),
        ),
      ),
    ],
  );

  return ProviderScope(
    overrides: [
      visitorRepositoryProvider.overrideWithValue(repo),
    ],
    child: MaterialApp.router(
      theme: AppTheme.light(),
      routerConfig: router,
    ),
  );
}

void main() {
  late MockVisitorRepository repo;

  setUp(() {
    repo = MockVisitorRepository();
  });

  testWidgets('renders visitor list and navigates to status on tap',
      (tester) async {
    when(() => repo.myVisitors()).thenAnswer((_) async => [
          {
            '_id': 'v-101',
            'visitorName': 'Ananya Verma',
            'purpose': 'Family visit',
            'status': 'expected',
          },
          {
            '_id': 'v-102',
            'visitorName': 'Karan Patel',
            'purpose': 'Parcel pickup',
            'status': 'departed',
          },
        ]);

    await tester.pumpWidget(_buildHomeApp(repo));
    await tester.pumpAndSettle();

    expect(find.text('My visitors'), findsOneWidget);
    expect(find.text('Ananya Verma'), findsOneWidget);
    expect(find.text('Family visit'), findsOneWidget);
    expect(find.text('Karan Patel'), findsOneWidget);

    await tester.tap(find.text('Ananya Verma'));
    await tester.pumpAndSettle();

    expect(find.text('Status Screen: v-101'), findsOneWidget);
  });

  testWidgets('renders empty state and navigates to register on CTA tap',
      (tester) async {
    when(() => repo.myVisitors()).thenAnswer((_) async => const []);

    await tester.pumpWidget(_buildHomeApp(repo));
    await tester.pumpAndSettle();

    expect(find.text('No visitors yet'), findsOneWidget);
    await tester.tap(find.text('Register a visitor'));
    await tester.pumpAndSettle();

    expect(find.text('Register Screen'), findsOneWidget);
  });

  testWidgets('renders error banner and retries on tap', (tester) async {
    var shouldFail = true;
    when(() => repo.myVisitors()).thenAnswer((_) async {
      if (shouldFail) {
        throw ApiException(message: 'Unable to load visitors.');
      }
      return [
        {
          '_id': 'v-201',
          'visitorName': 'Meera Nair',
          'purpose': 'Friend visit',
          'status': 'arrived',
        },
      ];
    });

    await tester.pumpWidget(_buildHomeApp(repo));
    await tester.pumpAndSettle();

    expect(find.text('Unable to load visitors.'), findsOneWidget);

    shouldFail = false;
    await tester.tap(find.text('Retry'));
    await tester.pumpAndSettle();

    expect(find.text('Meera Nair'), findsOneWidget);
  });

  testWidgets('renders feature-disabled state when module is disabled',
      (tester) async {
    when(() => repo.myVisitors()).thenThrow(
      ApiException(
        message: 'Feature disabled',
        code: 'FEATURE_DISABLED',
        statusCode: 403,
      ),
    );

    await tester.pumpWidget(_buildHomeApp(repo));
    await tester.pumpAndSettle();

    expect(
      find.text('Visitor management is not enabled. Contact your PG manager.'),
      findsOneWidget,
    );
  });
}
