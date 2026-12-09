import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

/// Every bottom-sheet body roots in `PortalSheetBody`, and the inset arithmetic
/// exists in exactly one file.
///
/// The wrapper's own numbers are tested in
/// `test/features/shared/portal_sheet_test.dart`. This guard is what stops the
/// ten call sites drifting back to their own `viewInsets.bottom + 20` formulas,
/// which is how the last row ended up under the home indicator in the first
/// place.
void main() {
  /// The sheet-bearing files and how many body roots each carries. profile has
  /// four sheet routes over three roots: the phone and emergency sheets share
  /// `_SheetScaffold`.
  const sheets = <String, int>{
    'lib/features/tenant/presentation/laundry_screen.dart': 1,
    'lib/features/tenant/presentation/payments_screen.dart': 2,
    'lib/features/tenant/presentation/profile_screen.dart': 3,
    'lib/features/tenant/presentation/leaves_screen.dart': 1,
    'lib/features/tenant/presentation/my_room_screen.dart': 1,
    'lib/features/tenant/presentation/complaints_screen.dart': 1,
    'lib/features/auth/presentation/login_screen.dart': 1,
  };

  /// The shapes that meant "this body works out its own bottom inset".
  const banned = <String>[
    'viewInsets.bottom + 20',
    'viewInsets.bottom,',
    'viewInsetsOf(ctx).bottom',
    'viewInsetsOf(context).bottom',
    'viewInsets.bottom)',
  ];

  test('all ten sheet bodies root in PortalSheetBody', () {
    final problems = <String>[];
    var total = 0;
    sheets.forEach((path, expected) {
      final found =
          'PortalSheetBody('.allMatches(File(path).readAsStringSync()).length;
      total += found;
      if (found != expected) {
        problems.add('$path: $found body roots, expected $expected');
      }
    });
    expect(problems, isEmpty, reason: problems.join('\n'));
    expect(total, 10);
  });

  test('no sheet body computes its own bottom inset', () {
    final problems = <String>[];
    for (final path in sheets.keys) {
      final lines = File(path).readAsLinesSync();
      for (var i = 0; i < lines.length; i++) {
        for (final shape in banned) {
          if (lines[i].contains(shape)) {
            problems.add('$path:${i + 1}: ${lines[i].trim()}');
          }
        }
      }
    }
    expect(problems, isEmpty, reason: problems.join('\n'));
  });

  test('the sheet wrapper is the only file in the app that reads viewInsets',
      () {
    final offenders = <String>[
      for (final entity in Directory('lib').listSync(recursive: true))
        if (entity is File &&
            entity.path.endsWith('.dart') &&
            !entity.path.endsWith('portal_widgets.dart') &&
            entity.readAsStringSync().contains('viewInsets'))
          entity.path,
    ];
    expect(offenders, isEmpty, reason: offenders.join('\n'));
  });
}
