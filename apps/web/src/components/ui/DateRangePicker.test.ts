/**
 * A report range must not accept an end date before its start date.
 *
 * `complaints/page.tsx` posts both halves of this range (`:924-936`), so a
 * `from` later than `to` leaves the page as a filter the API can only answer
 * with nothing. The two halves therefore have to bound each other at the picker
 * itself: `max` on From, `min` on To. The message below the pair is the only
 * feedback, so it also has to be announced (`role="alert"`), not just painted.
 *
 * The bounds are handed to `DatePicker`, which owns the calendar, so this test
 * stubs that child and reads the props it receives: the wiring is the fix, and
 * the alert is rendered for real in the second block.
 */
import { afterAll, describe, expect, it, mock } from 'bun:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import * as realDatePicker from './DatePicker';

const received: Array<Record<string, unknown>> = [];

// `mock.module` is process-wide and lasts until `mock.restore()`, so a factory that returns
// only `DatePicker` starves every later test file in the same run: `date-picker.test.ts`
// imports `calendarView` from this module and died with "Export named 'calendarView' not
// found" depending on file order. Stub the one export this test needs and pass the rest
// through untouched.
mock.module('./DatePicker', () => ({
  ...realDatePicker,
  DatePicker: (props: Record<string, unknown>) => {
    received.push(props);
    return createElement('span', { 'data-stub': 'date-picker' });
  },
}));

const { DateRangePicker } = await import('./DateRangePicker');

afterAll(() => {
  mock.restore();
});

function render(fromDate: string, toDate: string): string {
  received.length = 0;
  return renderToStaticMarkup(
    createElement(DateRangePicker, {
      fromDate,
      toDate,
      onFromChange: () => {},
      onToChange: () => {},
    }),
  );
}

describe('the two halves of a range bound each other', () => {
  it('gives From the To date as its ceiling', () => {
    render('2026-03-01', '2026-03-20');
    expect(received[0]?.max).toBe('2026-03-20');
  });

  it('gives To the From date as its floor', () => {
    render('2026-03-01', '2026-03-20');
    expect(received[1]?.min).toBe('2026-03-01');
  });

  it('leaves both open while the other half is still empty', () => {
    render('2026-03-01', '');
    expect(received[0]?.max).toBeUndefined();
  });
});

describe('an inverted range is announced, not only painted', () => {
  it('carries role="alert" with the sentence the screen shows', () => {
    const html = render('2026-03-20', '2026-03-01');
    expect(html).toContain('role="alert"');
    expect(html).toContain('From date must be on or before To date.');
  });

  it('says nothing when the range is the right way round', () => {
    const html = render('2026-03-01', '2026-03-20');
    expect(html).not.toContain('From date must be on or before To date.');
  });
});
