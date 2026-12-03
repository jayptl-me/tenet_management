import 'package:flutter_test/flutter_test.dart';
import 'package:tenet_pg_portal/features/shared/widgets/portal_widgets.dart';

void main() {
  test('machine months render as human months', () {
    expect(formatMonthLabel('2026-12'), 'December 2026');
    expect(formatMonthLabel(''), '--');
  });

  test('raw enum values render as human labels', () {
    expect(humanStatusLabel('geyser'), 'Geyser');
    expect(humanStatusLabel('high'), 'High');
    expect(humanStatusLabel('pending_verification'), 'Awaiting verification');
  });
}
