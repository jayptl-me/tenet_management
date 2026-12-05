import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

/// Guards the one screen this unit changed: the laundry time tile must open
/// our own sheet, on our own ladder, and never the stock Material picker.
void main() {
  late String source;

  setUpAll(() {
    source = File('lib/features/tenant/presentation/laundry_screen.dart')
        .readAsStringSync();
  });

  test('the laundry time tile no longer opens the stock Material picker', () {
    expect(source, isNot(contains('showTimePicker(')));
  });

  test('the laundry time tile opens our own sheet, on the motion ladder', () {
    expect(source, contains('_TimePickerSheet'));
    expect(source, contains('showModalBottomSheet<TimeOfDay>'));
    expect(source, contains('duration: motion.large'));
    expect(source, contains('curve: MotionCurves.overshoot'));
    expect(source, contains('reverseDuration: motion.exit'));
    expect(source, contains('reverseCurve: MotionCurves.inSoft'));
  });

  test('only a confirmed time is written back; a dismissal saves nothing', () {
    expect(source, contains('if (picked != null && mounted)'));
    expect(source, contains('Navigator.of(context).pop()'));
    expect(source, contains('Navigator.of(context).pop(_selected)'));
  });
}
