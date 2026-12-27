import 'dart:io';

// Every type this guard touches (Color, MaterialApp, AlertDialog, BuildContext,
// TextButton, Scaffold, Text, AnimatedModalBarrier, Brightness) lives in
// material_ui too; importing it here keeps the guard from being the last file
// that holds the deprecated SDK import alive.
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:tenet_pg_portal/core/theme/app_theme.dart';

/// The app builds on the Flutter team's own `material_ui` package now: the
/// SDK's `package:flutter/material.dart` is deprecated after 3.47 and its
/// design work is frozen, so every screen imports `package:material_ui`. This
/// guard keeps the old import from creeping back in.
///
/// It also holds the one look risk the swap carried. material_ui 1.12.0 moved
/// the dialog, sheet and drawer barrier from `Colors.black54` to the lighter
/// `ColorScheme.scrim` at 32%. The theme pins `Colors.black54` on all three and
/// no call site passes its own barrier colour, so every dialog, sheet and
/// drawer keeps today's dimming. The three widget tests prove the pins really
/// reach the painted barrier.
void main() {
  test('no file under lib imports the deprecated package:flutter/material.dart',
      () {
    final offenders = legacyImportFiles(readDartSources('lib'));
    expect(
      offenders,
      isEmpty,
      reason: 'import package:material_ui/material_ui.dart instead',
    );
  });

  test('the import guard bites when the old import comes back', () {
    final sources = <String, String>{
      'lib/features/tenant/presentation/home_screen.dart':
          "import 'package:flutter/material.dart';\n",
    };
    expect(
      legacyImportFiles(sources),
      ['lib/features/tenant/presentation/home_screen.dart'],
    );
  });

  test('every theme pins the dialog, sheet and drawer barrier colour', () {
    for (final id in PortalThemeId.values) {
      for (final brightness in Brightness.values) {
        final theme = AppTheme.forMode(id, brightness);
        final where = '${id.name} ${brightness.name}';
        expect(theme.dialogTheme.barrierColor, expectedBarrier,
            reason: 'dialog barrier $where');
        expect(theme.bottomSheetTheme.modalBarrierColor, expectedBarrier,
            reason: 'sheet barrier $where');
        expect(theme.drawerTheme.scrimColor, expectedBarrier,
            reason: 'drawer scrim $where');
      }
    }
  });

  test('no dialog or sheet call site passes its own barrier colour', () {
    final offenders = barrierOverrideFiles(readDartSources('lib'));
    expect(
      offenders,
      isEmpty,
      reason: 'the theme pins the barrier; a call-site override escapes it',
    );
  });

  test('the override guard bites when a call site pins its own barrier', () {
    final sources = <String, String>{
      'lib/features/tenant/presentation/payments_screen.dart':
          'showDialog<void>(\n'
              '  context: context,\n'
              '  barrierColor: Colors.red,\n'
              '  builder: (_) => const SizedBox(),\n'
              ');',
    };
    expect(
      barrierOverrideFiles(sources),
      ['lib/features/tenant/presentation/payments_screen.dart'],
    );
  });

  test('go_router stays on the material_ui-aware major', () {
    final pubspec = File('pubspec.yaml').readAsStringSync();
    // 17.4.0 type-checks for the SDK MaterialApp, so under material_ui it
    // silently stops giving routes a MaterialPage.
    expect(goRouterConstraint(pubspec), startsWith('^18.'));
  });

  test('the go_router guard bites on the old major', () {
    expect(goRouterConstraint('  go_router: ^17.4.0\n'), '^17.4.0');
  });

  testWidgets('a dialog resolves the pinned barrier colour', (tester) async {
    await tester.pumpWidget(_host(
      (context) => showDialog<void>(
        context: context,
        builder: (_) => const AlertDialog(content: Text('dialog')),
      ),
    ));
    await tester.tap(find.text('open'));
    await tester.pumpAndSettle();
    expect(_barrierColour(tester), expectedBarrier);
  });

  testWidgets('a modal sheet resolves the pinned barrier colour',
      (tester) async {
    await tester.pumpWidget(_host(
      (context) => showModalBottomSheet<void>(
        context: context,
        builder: (_) => const SizedBox(height: 40, child: Text('sheet')),
      ),
    ));
    await tester.tap(find.text('open'));
    await tester.pumpAndSettle();
    expect(_barrierColour(tester), expectedBarrier);
  });

  testWidgets('a drawer resolves the pinned scrim colour', (tester) async {
    await tester.pumpWidget(MaterialApp(
      theme: AppTheme.light(),
      home: Scaffold(
        drawer: const Drawer(child: Text('drawer')),
        body: const SizedBox.expand(),
      ),
    ));
    tester.state<ScaffoldState>(find.byType(Scaffold)).openDrawer();
    await tester.pumpAndSettle();
    expect(find.text('drawer'), findsOneWidget);
    expect(_drawerScrimColour(tester), expectedBarrier);
  });
}

/// Today's dimming, before material_ui 1.12.0 lightened it to a 32% scrim.
const Color expectedBarrier = Colors.black54;

/// File paths under [sources] that still import the deprecated SDK Material.
List<String> legacyImportFiles(Map<String, String> sources) => [
      for (final entry in sources.entries)
        if (entry.value.contains('package:flutter/material.dart')) entry.key,
    ];

/// File paths under [sources] whose dialog or sheet calls pass their own
/// barrier colour, escaping the theme pin.
List<String> barrierOverrideFiles(Map<String, String> sources) => [
      for (final entry in sources.entries)
        if (_passesBarrier(entry.value)) entry.key,
    ];

bool _passesBarrier(String source) {
  final opensDialogOrSheet = source.contains('showDialog') ||
      source.contains('showModalBottomSheet');
  return opensDialogOrSheet &&
      (source.contains('barrierColor:') ||
          source.contains('modalBarrierColor:'));
}

Widget _host(void Function(BuildContext) onTap) => MaterialApp(
      theme: AppTheme.light(),
      home: Scaffold(
        body: Builder(
          builder: (context) => Center(
            child: TextButton(
              onPressed: () => onTap(context),
              child: const Text('open'),
            ),
          ),
        ),
      ),
    );

Color? _barrierColour(WidgetTester tester) {
  final barriers = tester.widgetList<AnimatedModalBarrier>(
    find.byType(AnimatedModalBarrier),
  );
  return barriers.last.color.value;
}

/// The drawer scrim is a [ColoredBox] painted at the drawer controller's
/// animation value; fully open it carries the theme's scrim colour unscaled.
/// Dialogs and sheets paint an [AnimatedModalBarrier] instead, so this only
/// matches the drawer's translucent scrim.
Color? _drawerScrimColour(WidgetTester tester) {
  final scrims = tester
      .widgetList<ColoredBox>(find.byWidgetPredicate(
        (widget) =>
            widget is ColoredBox &&
            widget.color.a > 0 &&
            widget.color.a < 1,
      ))
      .map((box) => box.color)
      .toList();
  return scrims.isEmpty ? null : scrims.first;
}

/// Every Dart file under [root], keyed by path, so the guard reads the tree
/// the app actually ships rather than a list kept by hand.
Map<String, String> readDartSources(String root) => {
      for (final entity in Directory(root).listSync(recursive: true))
        if (entity is File && entity.path.endsWith('.dart'))
          entity.path: entity.readAsStringSync(),
    };

String? goRouterConstraint(String pubspec) =>
    RegExp(r'go_router:\s*(\^[0-9][^\s]*)').firstMatch(pubspec)?.group(1);
