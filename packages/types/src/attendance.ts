import { z } from 'zod';
import { populatedTenantRefSchema } from './tenant';

// ── Attendance ─────────────────────────────────────────
export const ATTENDANCE_STATUSES = ['present', 'absent', 'on_leave', 'not_returned'] as const;
export const attendanceStatusSchema = z.enum(ATTENDANCE_STATUSES);
export type AttendanceStatus = z.infer<typeof attendanceStatusSchema>;

export const ATTENDANCE_METHODS = ['manual', 'qr', 'app'] as const;
export const attendanceMethodSchema = z.enum(ATTENDANCE_METHODS);
export type AttendanceMethod = z.infer<typeof attendanceMethodSchema>;

export const LEAVE_STATUSES = ['pending', 'approved', 'rejected', 'cancelled'] as const;
export const leaveStatusSchema = z.enum(LEAVE_STATUSES);
export type LeaveStatus = z.infer<typeof leaveStatusSchema>;

// ── Request Schemas ────────────────────────────────────

export const attendanceCheckInSchema = z.strictObject({
  tenantId: z.string().min(1, 'Tenant ID is required'),
  method: attendanceMethodSchema.default('app'),
});

export const attendanceCheckOutSchema = z.strictObject({
  tenantId: z.string().min(1, 'Tenant ID is required'),
});

const attendanceTimeStringSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Time must be HH:mm (24-hour)')
  .optional();

export const attendanceManualCreateSchema = z.strictObject({
  tenantId: z.string().min(1, 'Tenant ID is required'),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD'),
  status: attendanceStatusSchema,
  checkIn: attendanceTimeStringSchema,
  checkOut: attendanceTimeStringSchema,
  method: attendanceMethodSchema.default('manual'),
  notes: z.string().max(500).optional(),
});

export const attendanceUpdateSchema = z.strictObject({
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  status: attendanceStatusSchema.optional(),
  // FE sends HH:mm; also accept ISO
  checkInTime: z.string().optional(),
  checkOutTime: z.string().optional(),
  checkIn: z.string().optional(),
  checkOut: z.string().optional(),
  notes: z.string().max(500).optional(),
});

// ── Response Schemas ───────────────────────────────────

export const attendancePopulatedRecordSchema = z.object({
  _id: z.string(),
  id: z.string().optional(),
  tenantId: z.union([populatedTenantRefSchema, z.string()]).nullable().optional(),
  tenant: z
    .object({
      _id: z.string().optional(),
      user: z
        .object({
          _id: z.string().optional(),
          name: z.string(),
          email: z.string().optional(),
          phone: z.string().optional(),
        })
        .nullable()
        .optional(),
      room: z
        .object({
          _id: z.string().optional(),
          roomNumber: z.string(),
        })
        .nullable()
        .optional(),
    })
    .nullable()
    .optional(),
  date: z.string(),
  status: z.string(),
  method: z.string().optional(),
  checkIn: z.string().nullable().optional(),
  checkOut: z.string().nullable().optional(),
  checkInTime: z.string().nullable().optional(),
  checkOutTime: z.string().nullable().optional(),
  recordedBy: z
    .union([
      z.object({
        _id: z.string(),
        name: z.string(),
      }),
      z.string(),
    ])
    .nullable()
    .optional(),
  notes: z.string().optional(),
  createdAt: z.string(),
  updatedAt: z.string().optional(),
});

export type AttendancePopulatedRow = z.infer<typeof attendancePopulatedRecordSchema>;

export const attendanceListResponseSchema = z.object({
  success: z.boolean(),
  data: z.array(attendancePopulatedRecordSchema),
  meta: z.object({
    total: z.number(),
    page: z.number(),
    limit: z.number(),
    totalPages: z.number(),
  }),
});

export type AttendanceListResponse = z.infer<typeof attendanceListResponseSchema>;

export const attendanceDayCountsSchema = z.object({
  present: z.number(),
  absent: z.number(),
  on_leave: z.number(),
  not_returned: z.number(),
  total: z.number(),
});

export const attendanceSummaryResponseSchema = z.object({
  fromDate: z.string().optional(),
  toDate: z.string().optional(),
  tenantId: z.string().nullable().optional(),
  days: z.record(attendanceDayCountsSchema),
});

export interface IAttendanceRecord {
  id: string;
  tenantId: string;
  date: string;
  checkIn: string | null;
  checkOut: string | null;
  status: AttendanceStatus;
  method: AttendanceMethod;
  recordedBy?: string;
  notes?: string;
  createdAt: string;
}

export interface IAttendanceSummary {
  total: number;
  present: number;
  absent: number;
  onLeave: number;
  notReturned: number;
}

export interface IAttendanceTodayResponse {
  date: string;
  summary: IAttendanceSummary;
  records: IAttendancePopulatedRecord[];
}

export interface IAttendanceDayCounts {
  present: number;
  absent: number;
  on_leave: number;
  not_returned: number;
  total: number;
}

export interface IAttendanceSummaryResponse {
  fromDate: string;
  toDate: string;
  tenantId: string | null;
  days: Record<string, IAttendanceDayCounts>;
}

export interface IAttendanceRangeQuery {
  fromDate?: string;
  toDate?: string;
  status?: AttendanceStatus | '';
  method?: AttendanceMethod | '';
  tenantId?: string;
}

export interface IAttendanceCheckInRequest {
  tenantId: string;
  method?: AttendanceMethod;
}

export interface IAttendanceCheckOutRequest {
  tenantId: string;
}

export interface IAttendanceManualCreate {
  tenantId: string;
  date: string;
  status: AttendanceStatus;
  checkIn?: string;
  checkOut?: string;
  method?: AttendanceMethod;
  notes?: string;
}

export interface IAttendanceUpdate {
  date?: string;
  status?: AttendanceStatus;
  checkInTime?: string;
  checkOutTime?: string;
  checkIn?: string;
  checkOut?: string;
  notes?: string;
}

export interface IAttendancePopulatedRecord {
  _id?: string;
  id?: string;
  tenantId?: string;
  tenant?: {
    _id: string;
    user?: {
      _id: string;
      name: string;
      email?: string;
      phone?: string;
    } | null;
    room?: {
      _id: string;
      roomNumber: string;
    } | null;
  } | null;
  date: string;
  status: AttendanceStatus;
  method?: AttendanceMethod;
  checkIn?: string | null;
  checkOut?: string | null;
  checkInTime?: string | null;
  checkOutTime?: string | null;
  recordedBy?:
    | {
        _id: string;
        name: string;
      }
    | string
    | null;
  notes?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface ILeaveApplication {
  id: string;
  tenantId: string;
  fromDate: string;
  toDate: string;
  reason: string;
  status: LeaveStatus;
  approvedBy?: string;
  approvedAt?: string;
  adminNotes?: string;
  createdAt: string;
}

export interface ILeaveApplicationCreate {
  tenantId?: string;
  fromDate: string;
  toDate: string;
  reason: string;
}
