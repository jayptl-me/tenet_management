import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:tenet_pg_portal/features/shared/widgets/portal_info_widgets.dart';

void main() {
  group('PortalSectionTitle', () {
    testWidgets('uses titleMedium with w800 and default bottom padding', (
      tester,
    ) async {
      late TextStyle? expectedMedium;
      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: Builder(
              builder: (context) {
                expectedMedium = Theme.of(context)
                    .textTheme
                    .titleMedium
                    ?.copyWith(fontWeight: FontWeight.w800);
                return const PortalSectionTitle('Room & Rent');
              },
            ),
          ),
        ),
      );

      final padding = tester.widget<Padding>(
        find.ancestor(
          of: find.text('Room & Rent'),
          matching: find.byType(Padding),
        ),
      );
      expect(padding.padding, const EdgeInsets.only(bottom: 8));

      final text = tester.widget<Text>(find.text('Room & Rent'));
      expect(text.style, expectedMedium);
    });

    testWidgets('uses titleSmall when small is true and supports overrides', (
      tester,
    ) async {
      late TextStyle? expectedSmall;
      const customStyle = TextStyle(fontSize: 18, fontWeight: FontWeight.w700);
      const customPadding = EdgeInsets.fromLTRB(4, 2, 4, 12);

      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: Builder(
              builder: (context) {
                expectedSmall = Theme.of(context)
                    .textTheme
                    .titleSmall
                    ?.copyWith(fontWeight: FontWeight.w800);
                return const Column(
                  children: [
                    PortalSectionTitle('Change password', small: true),
                    PortalSectionTitle(
                      'Custom Heading',
                      padding: customPadding,
                      style: customStyle,
                    ),
                  ],
                );
              },
            ),
          ),
        ),
      );

      final smallText = tester.widget<Text>(find.text('Change password'));
      expect(smallText.style, expectedSmall);

      final customText = tester.widget<Text>(find.text('Custom Heading'));
      expect(customText.style, customStyle);

      final padding = tester.widget<Padding>(
        find.ancestor(
          of: find.text('Custom Heading'),
          matching: find.byType(Padding),
        ),
      );
      expect(padding.padding, customPadding);
    });
  });

  group('PortalKeyValueRow', () {
    testWidgets('wraps value in Flexible by default and applies custom styling',
        (tester) async {
      await tester.pumpWidget(
        const MaterialApp(
          home: Scaffold(
            body: SizedBox(
              width: 240,
              child: PortalKeyValueRow(
                label: 'Payee',
                value: 'Very Long PG Management Business Name Pvt Ltd',
                padding: EdgeInsets.symmetric(vertical: 2),
                labelFontSize: 14,
                labelFontWeight: null,
                valueFontSize: 13,
                valueTextAlign: TextAlign.right,
              ),
            ),
          ),
        ),
      );

      expect(tester.takeException(), isNull);
      expect(
        find.ancestor(
          of: find.text('Very Long PG Management Business Name Pvt Ltd'),
          matching: find.byType(Flexible),
        ),
        findsOneWidget,
      );

      final padding = tester.widget<Padding>(
        find.descendant(
          of: find.byType(PortalKeyValueRow),
          matching: find.byType(Padding),
        ),
      );
      expect(padding.padding, const EdgeInsets.symmetric(vertical: 2));

      final labelText = tester.widget<Text>(find.text('Payee'));
      expect(labelText.style?.fontSize, 14);
      expect(labelText.style?.fontWeight, isNull);

      final valueText = tester.widget<Text>(
        find.text('Very Long PG Management Business Name Pvt Ltd'),
      );
      expect(valueText.style?.fontSize, 13);
      expect(valueText.style?.fontWeight, FontWeight.w700);
      expect(valueText.textAlign, TextAlign.right);
    });

    testWidgets('omits Flexible when flexibleValue is false', (tester) async {
      await tester.pumpWidget(
        const MaterialApp(
          home: Scaffold(
            body: PortalKeyValueRow(
              label: 'Month',
              value: 'December 2026',
              labelFontSize: 14,
              labelFontWeight: null,
              flexibleValue: false,
            ),
          ),
        ),
      );

      expect(
        find.ancestor(
          of: find.text('December 2026'),
          matching: find.byType(Flexible),
        ),
        findsNothing,
      );
      final valueText = tester.widget<Text>(find.text('December 2026'));
      expect(valueText.textAlign, isNull);
    });

    testWidgets('PortalKeyValueRow.tile renders dense ListTile layout', (
      tester,
    ) async {
      await tester.pumpWidget(
        const MaterialApp(
          home: Scaffold(
            body: PortalKeyValueRow.tile(
              label: 'Room',
              value: '101',
            ),
          ),
        ),
      );

      final tile = tester.widget<ListTile>(find.byType(ListTile));
      expect(tile.dense, isTrue);
      expect(tile.contentPadding, const EdgeInsets.symmetric(horizontal: 16));
      expect(find.text('Room'), findsOneWidget);
      expect(find.text('101'), findsOneWidget);

      final labelText = tester.widget<Text>(find.text('Room'));
      expect(labelText.style?.fontSize, 13);
      final valueText = tester.widget<Text>(find.text('101'));
      expect(valueText.style?.fontWeight, FontWeight.w700);
    });
  });
}
