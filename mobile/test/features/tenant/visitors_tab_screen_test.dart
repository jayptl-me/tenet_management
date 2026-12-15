import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:mocktail/mocktail.dart';
import 'package:tenet_pg_portal/core/config/app_features.dart';
import 'package:tenet_pg_portal/core/network/api_exception.dart';
import 'package:tenet_pg_portal/features/tenant/presentation/visitors_tab_screen.dart';
import 'package:tenet_pg_portal/features/visitor/data/visitor_repository.dart';
import 'package:tenet_pg_portal/features/visitor/presentation/visitor_home_screen.dart';

class MockVisitorRepository extends Mock implements VisitorRepository {}

class _FakeAppFeaturesNotifier extends StateNotifier<AsyncValue<AppFeatures>>
    implements AppFeaturesNotifier {
  _FakeAppFeaturesNotifier(AppFeatures features)
      : super(AsyncValue.data(features));

  @override
  Future<void> load() async {}
}

void main() {
  late MockVisitorRepository visitorRepo;

  setUp(() {
    visitorRepo = MockVisitorRepository();
  });

  Widget buildApp({
    required bool visitorManagementEnabled,
    required GoRouter router,
  }) {
    return ProviderScope(
      overrides: [
        appFeaturesProvider.overrideWith(
          (_) => _FakeAppFeaturesNotifier(
            AppFeatures(visitorManagementEnabled: visitorManagementEnabled),
          ),
        ),
        visitorRepositoryProvider.overrideWithValue(visitorRepo),
      ],
      child: MaterialApp.router(routerConfig: router),
    );
  }

  GoRouter createRouter() {
    return GoRouter(
      initialLocation: '/tenant/visitors',
      routes: [
        GoRoute(
          path: '/tenant/visitors',
          builder: (_, __) => const TenantVisitorsTabScreen(),
        ),
        GoRoute(
          path: '/visitor',
          builder: (_, __) => const Scaffold(body: Text('Visitor Portal')),
        ),
        GoRoute(
          path: '/visitor/register',
          builder: (_, __) => const Scaffold(body: Text('Register Visitor')),
        ),
      ],
    );
  }

  testWidgets(
      'shows Open portal and Register FAB when visitorManagementEnabled is true',
      (tester) async {
    when(() => visitorRepo.myVisitors()).thenAnswer((_) async => []);

    final router = createRouter();
    await tester.pumpWidget(
      buildApp(visitorManagementEnabled: true, router: router),
    );
    await tester.pumpAndSettle();

    expect(find.text('Open portal'), findsOneWidget);
    expect(find.text('Register'), findsOneWidget);

    await tester.tap(find.text('Open portal'));
    await tester.pumpAndSettle();
    expect(find.text('Visitor Portal'), findsOneWidget);

    router.go('/tenant/visitors');
    await tester.pumpAndSettle();

    await tester.tap(find.text('Register'));
    await tester.pumpAndSettle();
    expect(find.text('Register Visitor'), findsOneWidget);
  });

  testWidgets(
      'hides Open portal and Register FAB when visitorManagementEnabled is false',
      (tester) async {
    when(() => visitorRepo.myVisitors()).thenThrow(
      ApiException(
        message: 'Visitor management is disabled.',
        statusCode: 403,
        code: 'FEATURE_DISABLED',
      ),
    );

    await tester.pumpWidget(
      buildApp(visitorManagementEnabled: false, router: createRouter()),
    );
    await tester.pumpAndSettle();

    expect(find.text('Open portal'), findsNothing);
    expect(find.text('Register'), findsNothing);
    expect(find.byType(FloatingActionButton), findsNothing);
  });
}
