import 'package:material_ui/material_ui.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:tenet_pg_portal/features/shared/widgets/portal_widgets.dart';

/// The one place a sheet body clears the home indicator and the keyboard.
///
/// `showModalBottomSheet` removes the top inset and keeps the bottom one, so a
/// sheet body that pads itself with `viewInsets.bottom + 20` reaches its last
/// row 20 px from the physical edge — under the 34 px gesture bar on a modern
/// phone. `MediaQuery.padding.bottom` is derived from `viewInsets`, so a
/// `SafeArea` alone also stops moving the body once a keyboard is up.
void main() {
  /// The real layout surface, phone size, so a rect measured here is a rect on
  /// screen. The inset is supplied through `MediaQuery`, the same way the sheet
  /// route supplies it.
  void usePhoneSurface(WidgetTester tester) {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);
  }

  Widget rig({
    required double paddingBottom,
    required double viewInsetsBottom,
  }) {
    return MaterialApp(
      home: MediaQuery(
        data: MediaQueryData(
          size: const Size(390, 844),
          padding: EdgeInsets.only(bottom: paddingBottom),
          viewInsets: EdgeInsets.only(bottom: viewInsetsBottom),
        ),
        child: const Align(
          alignment: Alignment.bottomCenter,
          child: PortalSheetBody(
            child: SizedBox(height: 100, key: Key('body')),
          ),
        ),
      ),
    );
  }

  testWidgets('a sheet body ends above the home indicator', (tester) async {
    usePhoneSurface(tester);
    await tester.pumpWidget(rig(paddingBottom: 34, viewInsetsBottom: 0));

    final body = tester.getRect(find.byKey(const Key('body')));
    // Safe line: 844 - 34. Measured: 20 of gap plus the 34 gesture area.
    expect(body.bottom, lessThanOrEqualTo(844 - 34));
    expect(body.bottom, 844 - 34 - 20);
  });

  testWidgets('an open keyboard lifts the body by its own height',
      (tester) async {
    usePhoneSurface(tester);
    await tester.pumpWidget(rig(paddingBottom: 0, viewInsetsBottom: 336));

    final body = tester.getRect(find.byKey(const Key('body')));
    // No keyboard this rig ends at 824.0; a 336 px keyboard lifts it to 488.0.
    expect(body.bottom, 844 - 20 - 336);
  });

  /// The two cases above build the wrapper under a `MediaQuery` this test
  /// writes by hand. This one goes through Flutter's own `showModalBottomSheet`
  /// with the view's real padding, so the framework's own handling is in the
  /// measurement too: the route removes top padding and keeps the bottom one
  /// (`bottom_sheet.dart:1166`, 3.50.1). If a future Flutter changed that to
  /// `removeBottom`, this is the test that notices.
  testWidgets('the real modal route still clears the home indicator',
      (tester) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1.0;
    tester.view.padding = const FakeViewPadding(bottom: 34);
    tester.view.viewPadding = const FakeViewPadding(bottom: 34);
    addTearDown(tester.view.reset);

    await tester.pumpWidget(const MaterialApp(home: Scaffold()));
    showModalBottomSheet<void>(
      context: tester.element(find.byType(Scaffold)),
      builder: (_) => const PortalSheetBody(
        child: SizedBox(height: 100, key: Key('body')),
      ),
    );
    await tester.pumpAndSettle();

    final body = tester.getRect(find.byKey(const Key('body')));
    expect(body.bottom, 844 - 34 - 20);
  });
}
