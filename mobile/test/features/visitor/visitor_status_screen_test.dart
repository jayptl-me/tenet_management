import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:mocktail/mocktail.dart';
import 'package:tenet_pg_portal/core/network/api_exception.dart';
import 'package:tenet_pg_portal/core/theme/app_theme.dart';
import 'package:tenet_pg_portal/features/visitor/data/visitor_repository.dart';
import 'package:tenet_pg_portal/features/visitor/presentation/visitor_home_screen.dart';
import 'package:tenet_pg_portal/features/visitor/presentation/visitor_status_screen.dart';

class MockVisitorRepository extends Mock implements VisitorRepository {}

double _contrastRatio(Color a, Color b) {
  final l1 = a.computeLuminance();
  final l2 = b.computeLuminance();
  return (l1 > l2 ? l1 + 0.05 : l2 + 0.05) / (l1 > l2 ? l2 + 0.05 : l1 + 0.05);
}

Map<String, dynamic> _sampleVisitor({
  String id = '675a1b2c3d4e5f6a7b9a4c2f',
  String status = 'expected',
  bool useVirtualTenant = true,
}) {
  return {
    '_id': id,
    'tenantId': useVirtualTenant
        ? 'tenant-object-id-1'
        : {
            'user': {'name': 'Legacy Host'},
            'room': {'roomNumber': 'L01'},
          },
    if (useVirtualTenant)
      'tenant': {
        'user': {'name': 'Rahul Sharma'},
        'room': {'roomNumber': 'R02'},
      },
    'visitorName': 'Ananya Verma',
    'visitorPhone': '+919876543210',
    'purpose': 'Family visit',
    'expectedArrival': '2026-12-12T05:00:00.000Z',
    'status': status,
  };
}

Widget _buildRouterApp({
  required MockVisitorRepository repo,
  String initialLocation = '/visitor/status?id=675a1b2c3d4e5f6a7b9a4c2f',
  ThemeData? theme,
}) {
  final router = GoRouter(
    initialLocation: initialLocation,
    routes: [
      GoRoute(
        path: '/visitor',
        builder: (_, __) => const Scaffold(body: Text('All Visitors Route')),
      ),
      GoRoute(
        path: '/visitor/register',
        builder: (_, __) => const Scaffold(body: Text('Register Route')),
      ),
      GoRoute(
        path: '/visitor/status',
        builder: (_, state) => Scaffold(
          body: VisitorStatusScreen(
            visitorId: state.uri.queryParameters['id'],
          ),
        ),
      ),
    ],
  );

  return ProviderScope(
    overrides: [
      visitorRepositoryProvider.overrideWithValue(repo),
    ],
    child: MaterialApp.router(
      theme: theme ?? AppTheme.light(),
      routerConfig: router,
    ),
  );
}

void main() {
  late MockVisitorRepository repo;

  setUp(() {
    repo = MockVisitorRepository();
  });

  testWidgets(
      'displays Host Resident row from populated virtual tenant field',
      (tester) async {
    when(() => repo.getById('675a1b2c3d4e5f6a7b9a4c2f'))
        .thenAnswer((_) async => _sampleVisitor());

    await tester.pumpWidget(_buildRouterApp(repo: repo));
    await tester.pumpAndSettle();

    expect(find.text('DIGITAL VISITOR PASS'), findsOneWidget);
    expect(find.text('Ananya Verma'), findsOneWidget);
    expect(find.text('Host Resident'), findsOneWidget);
    expect(find.text('Rahul Sharma (Room R02)'), findsOneWidget);
  });

  testWidgets('falls back to tenantId map when virtual tenant is absent',
      (tester) async {
    when(() => repo.getById('675a1b2c3d4e5f6a7b9a4c2f'))
        .thenAnswer((_) async => _sampleVisitor(useVirtualTenant: false));

    await tester.pumpWidget(_buildRouterApp(repo: repo));
    await tester.pumpAndSettle();

    expect(find.text('Host Resident'), findsOneWidget);
    expect(find.text('Legacy Host (Room L01)'), findsOneWidget);
  });

  testWidgets('copies pass details with host resident name and room',
      (tester) async {
    when(() => repo.getById('675a1b2c3d4e5f6a7b9a4c2f'))
        .thenAnswer((_) async => _sampleVisitor());

    String? copiedText;
    tester.binding.defaultBinaryMessenger.setMockMethodCallHandler(
      SystemChannels.platform,
      (call) async {
        if (call.method == 'Clipboard.setData') {
          copiedText = (call.arguments as Map)['text'] as String?;
        }
        return null;
      },
    );
    addTearDown(() {
      tester.binding.defaultBinaryMessenger
          .setMockMethodCallHandler(SystemChannels.platform, null);
    });

    await tester.pumpWidget(_buildRouterApp(repo: repo));
    await tester.pumpAndSettle();

    await tester.tap(find.byTooltip('Copy pass details'));
    await tester.pump();

    expect(copiedText, isNotNull);
    expect(copiedText, contains('Pass Code: #9A4C2F'));
    expect(copiedText, contains('Visitor: Ananya Verma'));
    expect(copiedText, contains('Host: Rahul Sharma (Room R02)'));
    expect(copiedText, isNot(contains('Host: Tenant')));

    // Drain Toast auto-dismiss timer.
    await tester.pump(const Duration(seconds: 4));
    await tester.pumpAndSettle();
  });

  testWidgets(
      'pressing Load with a new visitor ID triggers getById exactly once',
      (tester) async {
    when(() => repo.getById('visitor-1'))
        .thenAnswer((_) async => _sampleVisitor(id: 'visitor-1'));
    when(() => repo.getById('visitor-2'))
        .thenAnswer((_) async => _sampleVisitor(id: 'visitor-2'));

    await tester.pumpWidget(
      _buildRouterApp(
        repo: repo,
        initialLocation: '/visitor/status?id=visitor-1',
      ),
    );
    await tester.pumpAndSettle();

    verify(() => repo.getById('visitor-1')).called(1);

    await tester.enterText(find.byType(TextField), 'visitor-2');
    await tester.tap(find.widgetWithText(FilledButton, 'Load'));
    await tester.pumpAndSettle();

    verify(() => repo.getById('visitor-2')).called(1);
  });

  testWidgets('pressing Load with the same visitor ID reloads directly once',
      (tester) async {
    when(() => repo.getById('visitor-1'))
        .thenAnswer((_) async => _sampleVisitor(id: 'visitor-1'));

    await tester.pumpWidget(
      _buildRouterApp(
        repo: repo,
        initialLocation: '/visitor/status?id=visitor-1',
      ),
    );
    await tester.pumpAndSettle();
    verify(() => repo.getById('visitor-1')).called(1);

    await tester.tap(find.widgetWithText(FilledButton, 'Load'));
    await tester.pumpAndSettle();
    verify(() => repo.getById('visitor-1')).called(1);
  });

  testWidgets('cancel pass calls repository cancel and reloads visitor',
      (tester) async {
    var cancelled = false;
    when(() => repo.getById('visitor-1')).thenAnswer(
      (_) async => _sampleVisitor(
        id: 'visitor-1',
        status: cancelled ? 'cancelled' : 'expected',
      ),
    );
    when(() => repo.cancel('visitor-1')).thenAnswer((_) async {
      cancelled = true;
    });

    await tester.pumpWidget(
      _buildRouterApp(
        repo: repo,
        initialLocation: '/visitor/status?id=visitor-1',
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Cancel pass'), findsOneWidget);
    await tester.tap(find.text('Cancel pass'));
    await tester.pumpAndSettle();

    verify(() => repo.cancel('visitor-1')).called(1);
    verify(() => repo.getById('visitor-1')).called(2);
    expect(
      find.textContaining('This visitor pass is cancelled.'),
      findsOneWidget,
    );

    await tester.pump(const Duration(seconds: 4));
    await tester.pumpAndSettle();
  });

  testWidgets('shows error banner on failure and retries load', (tester) async {
    var shouldFail = true;
    when(() => repo.getById('visitor-err')).thenAnswer((_) async {
      if (shouldFail) {
        throw ApiException(message: 'Visitor pass could not be loaded.');
      }
      return _sampleVisitor(id: 'visitor-err');
    });

    await tester.pumpWidget(
      _buildRouterApp(
        repo: repo,
        initialLocation: '/visitor/status?id=visitor-err',
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Visitor pass could not be loaded.'), findsOneWidget);

    shouldFail = false;
    await tester.tap(find.text('Retry'));
    await tester.pumpAndSettle();

    expect(find.text('Ananya Verma'), findsOneWidget);
    expect(find.text('Rahul Sharma (Room R02)'), findsOneWidget);
  });

  testWidgets(
      'Host Resident label and value maintain at least 4.5:1 contrast in light and dark themes',
      (tester) async {
    when(() => repo.getById('675a1b2c3d4e5f6a7b9a4c2f'))
        .thenAnswer((_) async => _sampleVisitor());

    for (final theme in [AppTheme.light(), AppTheme.dark()]) {
      await tester.pumpWidget(_buildRouterApp(repo: repo, theme: theme));
      await tester.pumpAndSettle();

      final labelFinder = find.text('Host Resident');
      final valueFinder = find.text('Rahul Sharma (Room R02)');
      expect(labelFinder, findsOneWidget);
      expect(valueFinder, findsOneWidget);

      final ctx = tester.element(labelFinder);
      final tokens = AppTheme.tokensOf(ctx);
      final cs = Theme.of(ctx).colorScheme;
      final panelBg = Color.alphaBlend(
        cs.surfaceContainerHighest.withValues(alpha: 0.4),
        tokens.card,
      );

      final labelText = tester.widget<Text>(labelFinder);
      final labelColor = labelText.style?.color ?? tokens.text;
      final valueColor = DefaultTextStyle.of(ctx).style.color ?? tokens.text;

      expect(
        _contrastRatio(labelColor, panelBg),
        greaterThanOrEqualTo(4.5),
        reason: 'Host Resident label contrast in ${theme.brightness}',
      );
      expect(
        _contrastRatio(valueColor, panelBg),
        greaterThanOrEqualTo(4.5),
        reason: 'Host Resident value contrast in ${theme.brightness}',
      );
    }
  });
}
