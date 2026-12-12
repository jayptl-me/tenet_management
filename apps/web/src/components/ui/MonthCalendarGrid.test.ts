import { describe, expect, it } from 'bun:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AttendanceMonthCalendar, buildAttendanceDayLabel } from './AttendanceMonthCalendar';
import {
  MonthCalendarGrid,
  buildMonthWeeks,
  formatAccessibleDate,
  nextCalendarFocusDay,
} from './MonthCalendarGrid';
import { ServiceStatusChip, ServiceStatusIndicator } from './ServiceStatusIndicator';
import { TenantStayCalendar, buildStayDayLabel } from './TenantStayCalendar';

describe('MonthCalendarGrid ARIA structure and keyboard navigation', () => {
  it('renders a semantic table grid with columnheader, row, gridcell, aria-selected, aria-current, and roving tabIndex', () => {
    const html = renderToStaticMarkup(
      createElement(MonthCalendarGrid, {
        year: 2026,
        month: 11, // December 2026 (starts on Tuesday)
        ariaLabel: 'Attendance days for December 2026',
        todayYmd: '2026-12-11',
        selectedDay: '2026-12-05',
        getDayAriaLabel: ({ ymd }) => formatAccessibleDate(ymd),
        getDayButtonClassName: () => 'day-btn',
        renderDayContent: ({ day }) => createElement('span', null, day),
      }),
    );

    expect(html).toContain('<table role="grid"');
    expect(html).toContain('<thead><tr>');
    expect(html.match(/role="columnheader"/g)?.length).toBe(7);
    expect(html.match(/scope="col"/g)?.length).toBe(7);
    expect(html).toContain('aria-label="Monday"');
    expect(html).toContain('aria-label="Sunday"');
    expect(html).toContain('<tbody>');
    expect(html.match(/<td role="gridcell"/g)?.length).toBe(35);
    expect(html).toContain('aria-selected="true"');
    expect(html).toContain('aria-current="date"');
    // Roving tabindex: exactly one button has tabindex="0" (the selected day)
    expect(html.match(/tabindex="0"/g)?.length).toBe(1);
    expect(html.match(/tabindex="-1"/g)?.length).toBe(30);
  });

  it('navigates across days with ArrowLeft, ArrowRight, ArrowUp, ArrowDown, Home, End without trapping Tab', () => {
    const weeks = buildMonthWeeks(2026, 11); // Dec 2026: 1st is Tue, 11th is Fri
    expect(nextCalendarFocusDay(weeks, '2026-12-11', 'ArrowLeft')).toBe('2026-12-10');
    expect(nextCalendarFocusDay(weeks, '2026-12-11', 'ArrowRight')).toBe('2026-12-12');
    expect(nextCalendarFocusDay(weeks, '2026-12-11', 'ArrowUp')).toBe('2026-12-04');
    expect(nextCalendarFocusDay(weeks, '2026-12-11', 'ArrowDown')).toBe('2026-12-18');
    expect(nextCalendarFocusDay(weeks, '2026-12-11', 'Home')).toBe('2026-12-07');
    expect(nextCalendarFocusDay(weeks, '2026-12-11', 'End')).toBe('2026-12-13');

    // Clamps at month start and end
    expect(nextCalendarFocusDay(weeks, '2026-12-01', 'ArrowLeft')).toBe('2026-12-01');
    expect(nextCalendarFocusDay(weeks, '2026-12-01', 'Home')).toBe('2026-12-01');
    expect(nextCalendarFocusDay(weeks, '2026-12-31', 'ArrowRight')).toBe('2026-12-31');
    expect(nextCalendarFocusDay(weeks, '2026-12-31', 'End')).toBe('2026-12-31');

    // Never intercepts Tab
    expect(nextCalendarFocusDay(weeks, '2026-12-11', 'Tab')).toBeNull();
  });
});

describe('AttendanceMonthCalendar accessibility and shape markers', () => {
  it('builds complete day labels with full date, today state, and status breakdown', () => {
    const label = buildAttendanceDayLabel('2026-12-11', true, {
      present: 22,
      absent: 1,
      on_leave: 2,
      not_returned: 1,
      pending_review: 3,
      total: 29,
    });
    expect(label).toContain('December');
    expect(label).toContain('2026');
    expect(label).toContain('Today');
    expect(label).toContain('22 present');
    expect(label).toContain('1 absent');
    expect(label).toContain('2 on leave');
    expect(label).toContain('1 not returned');
    expect(label).toContain('3 pending review');

    const emptyLabel = buildAttendanceDayLabel('2026-12-15', false);
    expect(emptyLabel).toContain('no attendance records');
  });

  it('renders valid grid roles and all 5 distinct 24x24 status SVG markers plus legend', () => {
    const html = renderToStaticMarkup(
      createElement(AttendanceMonthCalendar, {
        initialYear: 2026,
        initialMonth: 11,
        today: '2026-12-11',
        selectedDay: '2026-12-11',
        days: {
          '2026-12-01': {
            present: 22,
            absent: 0,
            on_leave: 0,
            not_returned: 0,
            pending_review: 0,
            total: 22,
          },
          '2026-12-03': {
            present: 0,
            absent: 0,
            on_leave: 2,
            not_returned: 0,
            pending_review: 0,
            total: 2,
          },
          '2026-12-05': {
            present: 0,
            absent: 1,
            on_leave: 0,
            not_returned: 0,
            pending_review: 0,
            total: 1,
          },
          '2026-12-08': {
            present: 0,
            absent: 0,
            on_leave: 0,
            not_returned: 2,
            pending_review: 0,
            total: 2,
          },
          '2026-12-11': {
            present: 0,
            absent: 0,
            on_leave: 0,
            not_returned: 0,
            pending_review: 1,
            total: 1,
          },
        },
      }),
    );

    expect(html).toContain('<table role="grid"');
    expect(html).toContain('data-glyph="present"');
    expect(html).toContain('data-glyph="absent"');
    expect(html).toContain('data-glyph="on_leave"');
    expect(html).toContain('data-glyph="not_returned"');
    expect(html).toContain('data-glyph="pending_review"');
    expect(html).toContain('viewBox="0 0 24 24"');
    expect(html).toContain('stroke-width="1.5"');
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain('Pending review');
    expect(html).toContain('Not returned');
  });
});

describe('TenantStayCalendar accessibility, stay rail, and event markers', () => {
  it('builds complete stay day labels with stay range, boundaries, and event categories', () => {
    const label = buildStayDayLabel('2026-12-01', {
      isToday: false,
      inStay: true,
      isMoveIn: true,
      isMoveOut: false,
      events: [
        { id: '1', date: '2026-12-01', type: 'payment', title: 'Rent paid' },
        { id: '2', date: '2026-12-01', type: 'complaint_filed', title: 'Water pressure' },
        { id: '3', date: '2026-12-01', type: 'complaint_filed', title: 'Bulb' },
      ],
    });
    expect(label).toContain('December');
    expect(label).toContain('in stay');
    expect(label).toContain('move-in');
    expect(label).toContain('1 payment');
    expect(label).toContain('2 complaints');
  });

  it('renders top accent rail, In/Out micro-tags, and distinct stay event SVG glyphs', () => {
    const html = renderToStaticMarkup(
      createElement(TenantStayCalendar, {
        moveInDate: '2026-12-01',
        moveOutDate: '2026-12-20',
        isActive: false,
        events: [
          { id: 'e1', date: '2026-12-05', type: 'payment', title: 'December rent' },
          { id: 'e2', date: '2026-12-08', type: 'complaint_filed', title: 'Wi-Fi slow' },
          { id: 'e3', date: '2026-12-12', type: 'leave', title: 'Weekend leave' },
          { id: 'e4', date: '2026-12-15', type: 'notice', title: 'House notice' },
        ],
      }),
    );

    expect(html).toContain('<table role="grid"');
    expect(html).toContain('data-stay-rail="true"');
    expect(html).toContain('data-stay-boundary="In"');
    expect(html).toContain('data-stay-boundary="Out"');
    expect(html).toContain('data-glyph="payment"');
    expect(html).toContain('data-glyph="complaint"');
    expect(html).toContain('data-glyph="leave"');
    expect(html).toContain('data-glyph="notice"');
  });
});

describe('ServiceStatusIndicator accessible chips', () => {
  it('renders service name, 24x24 aria-hidden status glyph, and short status words at all viewport widths without title-only tooltips', () => {
    const html = renderToStaticMarkup(
      createElement(ServiceStatusIndicator, {
        services: [
          { serviceType: 'wifi', label: 'Wi-Fi', status: 'operational' },
          { serviceType: 'power', label: 'Power', status: 'degraded', openComplaintCount: 1 },
          { serviceType: 'water', label: 'Water', status: 'down', openComplaintCount: 2 },
        ],
      }),
    );

    expect(html).toContain('Wi-Fi');
    expect(html).toContain('OK');
    expect(html).toContain('Power');
    expect(html).toContain('Degraded');
    expect(html).toContain('Water');
    expect(html).toContain('Down');
    expect(html).toContain('data-glyph="service-ok"');
    expect(html).toContain('data-glyph="service-degraded"');
    expect(html).toContain('data-glyph="service-down"');
    expect(html).toContain('viewBox="0 0 24 24"');
    expect(html).toContain('aria-hidden="true"');
    // Must not hide service labels below 640px or rely on mouse-only title attributes
    expect(html).not.toContain('hidden sm:inline');
    expect(html).not.toContain('title=');
  });

  it('renders a standalone ServiceStatusChip cleanly', () => {
    const html = renderToStaticMarkup(
      createElement(ServiceStatusChip, { label: 'Geyser', status: 'degraded' }),
    );
    expect(html).toContain('Geyser');
    expect(html).toContain('Degraded');
    expect(html).toContain('data-glyph="service-degraded"');
  });
});
