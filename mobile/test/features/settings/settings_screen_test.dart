import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:tenet_pg_portal/core/theme/app_theme.dart';
import 'package:tenet_pg_portal/core/theme/theme_provider.dart';
import 'package:tenet_pg_portal/features/settings/presentation/settings_screen.dart';
import 'package:tenet_pg_portal/features/shared/widgets/portal_widgets.dart';

class _FakeThemePreferenceNotifier extends ThemePreferenceNotifier {
  _FakeThemePreferenceNotifier(super.ref);

  final List<PortalThemeId> selectedHistory = [];

  @override
  Future<void> select(PortalThemeId id) async {
    selectedHistory.add(id);
    state = state.copyWith(id: id);
  }
}

void main() {
  setUp(() {
    SharedPreferences.setMockInitialValues({});
  });

  testWidgets('renders all themes and updates selection on tap',
      (tester) async {
    tester.view.physicalSize = const Size(800, 1800);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);

    late _FakeThemePreferenceNotifier notifier;

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          themePreferenceProvider.overrideWith((ref) {
            notifier = _FakeThemePreferenceNotifier(ref);
            return notifier;
          }),
        ],
        child: const MaterialApp(home: SettingsScreen()),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Settings'), findsOneWidget);
    expect(find.text('Soft Clay'), findsOneWidget);
    expect(find.text('Calm Teal'), findsOneWidget);
    expect(find.byIcon(Icons.check_circle), findsOneWidget);

    await tester.tap(find.text('Calm Teal'));
    await tester.pumpAndSettle();

    expect(notifier.selectedHistory, [PortalThemeId.calmTeal]);
  });

  testWidgets('TenantBackButton pops when pushed from another route',
      (tester) async {
    final router = GoRouter(
      initialLocation: '/tenant/more',
      routes: [
        GoRoute(
          path: '/tenant',
          builder: (_, __) => const Scaffold(body: Text('Tenant Home')),
        ),
        GoRoute(
          path: '/tenant/more',
          builder: (context, __) => Scaffold(
            body: ElevatedButton(
              onPressed: () => context.push('/tenant/settings'),
              child: const Text('Open settings'),
            ),
          ),
        ),
        GoRoute(
          path: '/tenant/settings',
          builder: (_, __) => const SettingsScreen(),
        ),
      ],
    );

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          themePreferenceProvider
              .overrideWith((ref) => _FakeThemePreferenceNotifier(ref)),
        ],
        child: MaterialApp.router(routerConfig: router),
      ),
    );
    await tester.pumpAndSettle();

    await tester.tap(find.text('Open settings'));
    await tester.pumpAndSettle();

    expect(find.byType(TenantBackButton), findsOneWidget);
    await tester.tap(find.byType(TenantBackButton));
    await tester.pumpAndSettle();

    expect(find.text('Open settings'), findsOneWidget);
  });

  testWidgets(
      'TenantBackButton navigates to /tenant when /tenant/settings is root',
      (tester) async {
    final router = GoRouter(
      initialLocation: '/tenant/settings',
      routes: [
        GoRoute(
          path: '/tenant',
          builder: (_, __) => const Scaffold(body: Text('Tenant Home')),
        ),
        GoRoute(
          path: '/tenant/settings',
          builder: (_, __) => const SettingsScreen(),
        ),
      ],
    );

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          themePreferenceProvider
              .overrideWith((ref) => _FakeThemePreferenceNotifier(ref)),
        ],
        child: MaterialApp.router(routerConfig: router),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.byType(TenantBackButton), findsOneWidget);
    await tester.tap(find.byType(TenantBackButton));
    await tester.pumpAndSettle();

    expect(find.text('Tenant Home'), findsOneWidget);
  });
}
