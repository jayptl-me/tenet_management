import 'package:flutter_test/flutter_test.dart';
import 'package:tenet_pg_portal/features/shared/widgets/portal_widgets.dart';

void main() {
  test('machine months render as human months', () {
    expect(formatMonthLabel('2026-12'), 'December 2026');
    expect(formatMonthLabel(''), '--');
  });

  test('formatTime does not orphan the meridiem from the clock', () {
    final formatted = formatTime('2026-12-02T13:00:00.000Z');
    expect(formatted, contains('\u00A0PM'));
    expect(formatted, isNot(contains(' PM')));
  });

  test('next-day attendance checkout is marked as the next day', () {
    expect(
      attendanceCheckoutIsNextDay({
        'date': '2026-12-02',
        'sessions': [
          {
            'checkIn': '2026-12-02T08:42:00.000Z',
            'checkOut': '2026-12-02T18:36:00.000Z',
          },
        ],
      }),
      isTrue,
    );
    expect(
      attendanceCheckoutIsNextDay({
        'date': '2026-12-02',
        'sessions': [
          {
            'checkIn': '2026-12-02T08:42:00.000Z',
            'checkOut': '2026-12-02T10:00:00.000Z',
          },
        ],
      }),
      isFalse,
    );
  });

  test('next-day attendance checkout uses checkOutTime fallback fields', () {
    expect(
      attendanceCheckoutIsNextDay({
        'date': '2026-12-02',
        'checkInTime': '2026-12-02T08:42:00.000Z',
        'checkOutTime': '2026-12-02T18:36:00.000Z',
      }),
      isTrue,
    );
  });

  test('attendance rows derive display times from sessions when present', () {
    final times = attendanceDisplayTimes({
      'checkIn': '2026-12-03T08:42:00.000Z',
      'checkOut': '2026-12-03T06:49:00.000Z',
      'sessions': [
        {
          'checkIn': '2026-12-03T06:29:00.000Z',
          'checkOut': '2026-12-03T06:49:00.000Z'
        },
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
  test('humanizeMonthText humanizes machine months inside invoice lines', () {
    expect(
        humanizeMonthText('Room Rent - 2026-12'), 'Room Rent - December 2026');
  });
}
