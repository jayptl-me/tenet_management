import 'package:flutter_test/flutter_test.dart';
import 'package:tenet_pg_portal/features/shared/widgets/portal_widgets.dart';

void main() {
  test('machine months render as human months', () {
    expect(formatMonthLabel('2026-12'), 'December 2026');
    expect(formatMonthLabel(''), '--');
  });

  test('attendance rows derive display times from sessions when present', () {
    final times = attendanceDisplayTimes({
      'checkIn': '2026-12-03T08:42:00.000Z',
      'checkOut': '2026-12-03T06:49:00.000Z',
      'sessions': [
        {'checkIn': '2026-12-03T06:29:00.000Z', 'checkOut': '2026-12-03T06:49:00.000Z'},
      ],
    });
    expect(times.checkIn, '2026-12-03T06:29:00.000Z');
    expect(times.checkOut, '2026-12-03T06:49:00.000Z');
  });

  test('raw enum values render as human labels', () {
    expect(humanStatusLabel('geyser'), 'Geyser');
    expect(humanStatusLabel('high'), 'High');
    expect(humanStatusLabel('pending_verification'), 'Awaiting verification');
  });
}
