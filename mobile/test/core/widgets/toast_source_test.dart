import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

/// One message for the whole app.
///
/// Jay, 4 Dec: every interaction is ours and opens and closes with our motion.
/// Material's stock grey bar is not ours, and forty-odd screens each styling
/// their own is how they drift apart, so the app keeps exactly one message
/// component: `Toast.show` in `core/widgets/toast.dart`. This guard fails the
/// moment a stock bar comes back into `lib`.
void main() {
  test('no file under lib shows the stock grey message bar', () {
    final offenders = stockBarFiles(readDartSources('lib'));
    expect(
      offenders,
      isEmpty,
      reason: 'use Toast.show(context, message, type: ToastType.x) instead',
    );
  });

  test('the guard bites when a stock bar is added back', () {
    final sources = <String, String>{
      'lib/features/tenant/presentation/home_screen.dart':
          "ScaffoldMessenger.of(context).showSnackBar(\n"
              "  SnackBar(content: Text('Saved')),\n"
              ');',
    };
    expect(
      stockBarFiles(sources),
      ['lib/features/tenant/presentation/home_screen.dart'],
    );
  });

  test('the guard would catch a bar quoted inside a comment too', () {
    final sources = <String, String>{
      'lib/features/tenant/presentation/meals_screen.dart':
          '// TODO: replace the SnackBar below\nfinal x = 1;',
    };
    expect(
      stockBarFiles(sources),
      ['lib/features/tenant/presentation/meals_screen.dart'],
    );
  });
}

/// The file paths, under [sources], that name the stock message bar.
List<String> stockBarFiles(Map<String, String> sources) => [
      for (final entry in sources.entries)
        if (entry.value.contains('SnackBar')) entry.key,
    ];

/// Every Dart file under [root], keyed by path, so the guard reads the tree
/// the app actually ships rather than a list kept by hand.
Map<String, String> readDartSources(String root) => {
      for (final entity in Directory(root).listSync(recursive: true))
        if (entity is File && entity.path.endsWith('.dart'))
          entity.path: entity.readAsStringSync(),
    };
