// ── Common ─────────────────────────────────────────────
export type {
  IPaginationParams,
  IPaginatedResponse,
  IApiSuccess,
  IApiError,
  IApiResponse,
  MonthString,
  INR,
  IAddress,
  ISocialLinks,
} from './common';

// ── Tokens (has runtime export) ────────────────────────
export type { IBrandTokens, StatusVariant } from './tokens';
export { DEFAULT_BRAND_TOKENS, STATUS_COLOR_MAP } from './tokens';

// ── User ───────────────────────────────────────────────
export type {
  IUserRole,
  IUser,
  IUserCreate,
  IUserWithTokens,
  ILoginRequest,
  IChangePasswordRequest,
} from './user';

// ── Auth ───────────────────────────────────────────────
export type {
  ILoginRequest as IAuthLoginRequest,
  ILoginResponse,
  IChangePasswordRequest as IAuthChangePasswordRequest,
  IForgotPasswordRequest,
  IResetPasswordRequest,
  IRefreshTokenRequest,
} from './auth';

// ── Floor ──────────────────────────────────────────────
export type {
  AmenityCount,
  IFloor,
  IFloorCreate,
  IFloorUpdate,
  FloorServiceSummary,
  FloorOverviewStats,
  FloorOverviewBed,
  FloorOverviewRow,
  FloorDetail,
  FloorDetailStats,
  FloorRoomListingBed,
  FloorRoomListing,
  FloorRoomsResponse,
} from './floor';
export {
  amenityCountSchema,
  createFloorSchema,
  updateFloorSchema,
  floorServiceSummarySchema,
  floorOverviewStatsSchema,
  floorOverviewBedSchema,
  floorOverviewRowSchema,
  floorDetailSchema,
  floorDetailStatsSchema,
  floorRoomListingBedSchema,
  floorRoomListingSchema,
  floorRoomsResponseSchema,
} from './floor';

// ── Room ───────────────────────────────────────────────
export type {
  SharingType,
  RoomAmenityStatus,
  IBed,
  IRoom,
  IRoomCreate,
  IRoomWithOccupants,
} from './room';

// ── Tenant ─────────────────────────────────────────────
export type {
  GovIdType,
  BedId,
  TenantGender,
  OccupationCategory,
  ICreateTenantPayload,
  IUpdateTenantPayload,
  IReinstateTenantPayload,
  ISelfProfileUpdatePayload,
  PopulatedUser,
  PopulatedFloorRef,
  PopulatedRoom,
  PopulatedTenantRef,
  TenantPreview,
  TenantListRow,
  TenantsListResponse,
  ITenantDocuments,
  IEmergencyContact,
  ILocalReference,
  IVerificationProfile,
  ITenant,
  ITenantCreate,
  ITenantCreateResponse,
  ITenantTransfer,
} from './tenant';
export {
  GOV_ID_TYPES,
  govIdTypeSchema,
  BED_IDS,
  bedIdSchema,
  TENANT_GENDERS,
  tenantGenderSchema,
  OCCUPATION_CATEGORIES,
  occupationCategorySchema,
  emergencyContactSchema,
  tenantPermanentAddressSchema,
  localReferenceSchema,
  verificationProfileSchema,
  createTenantSchema,
  updateTenantSchema,
  reinstateTenantSchema,
  selfProfileUpdateSchema,
  populatedUserSchema,
  populatedFloorRefSchema,
  populatedRoomSchema,
  populatedTenantRefSchema,
  tenantPreviewSchema,
  tenantListRowSchema,
  tenantsListResponseSchema,
} from './tenant';

// ── Payment ────────────────────────────────────────────
export type {
  IPaymentStatus,
  IPaymentType,
  IPaymentMethod,
  IPayment,
  IOfflinePaymentCreate,
  IPaymentUpdate,
  IPaymentQrResponse,
  IPaymentUtrSubmit,
  IPaymentListItem,
} from './payment';

// ── Invoice ────────────────────────────────────────────
export type {
  IInvoiceStatus,
  IInvoiceLineItem,
  IInvoice,
  IInvoiceUpdate,
  IInvoiceGenerateSingle,
  IInvoiceListItem,
} from './invoice';

// ── Electricity ────────────────────────────────────────
export type {
  IElectricityBillStatus,
  IRoomReading,
  IElectricityBill,
  IElectricityBillCreate,
  IElectricityBillUpdate,
} from './electricity';

// ── Complaint ──────────────────────────────────────────
export type {
  IComplaintCategory,
  IComplaintPriority,
  IComplaintStatus,
  IComplaint,
  IComplaintCreate,
  IComplaintStatusUpdate,
  IComplaintUpdate,
} from './complaint';

// ── Service ────────────────────────────────────────────
export type {
  IServiceType,
  IServiceStatus,
  IServiceStatusDoc,
  IServiceStatusUpdate,
  IServiceCreate,
} from './service';

// ── Meal ───────────────────────────────────────────────
export type {
  MealType,
  MealFeedbackStatus,
  MealFeedbackCategory,
  IMealFeedback,
  IMealFeedbackCreate,
  IAdminMealFeedbackCreate,
  IMealFeedbackSummaryRow,
  IMealFeedbackSummary,
} from './meal';

// ── Menu ───────────────────────────────────────────────
export type { IMenuItem, IDailyMenu, IDailyMenuCreate } from './menu';

// ── Notification ───────────────────────────────────────
export type { INotificationType, INotification, INotificationCreate } from './notification';

export type {
  IEnquiryStatus,
  IEnquirySource,
  IPreferredSharing,
  IEnquiry,
  IEnquiryCreate,
  IEnquiryStats,
} from './enquiry';

// ── AppConfig ──────────────────────────────────────────
export type {
  AmenityCategory,
  AmenityDefinition,
  ThemePreset,
  ThemeMode,
  ThemeSettings,
  ITestimonial,
  IFeatureFlags,
  IAppConfig,
  IAppConfigPublic,
  IAppConfigUpdate,
} from './appConfig';

// ── Dashboard ──────────────────────────────────────────
export type {
  IDashboardOccupancyStats,
  IDashboardRevenueStats,
  IDashboardComplaintStats,
  IDashboardServiceStats,
  IDashboardEnquiryStats,
  IRevenueHistoryPoint,
  IOccupancyHistoryPoint,
  IMealFeedbackTrendPoint,
  IServiceHistoryEvent,
  IComplaintByCategory,
  IPaymentFunnelStage,
  IAmenityHealthBreakdown,
  IDashboardComplaintRecent,
  IDashboardEnquiryRecent,
  IDashboardRecent,
  IDashboardStats,
  IComplaintSlaMetrics,
} from './dashboard';

// ── Visitor ────────────────────────────────────────────
export type { IVisitor, IVisitorRegister } from './visitor';

// ── Laundry ────────────────────────────────────────────
export type {
  LaundrySlotStatus,
  ILaundrySlot,
  ILaundrySlotCreate,
  ILaundrySlotUpdate,
} from './laundry';

// ── Notice ─────────────────────────────────────────────
export type { NoticeTargetType, INoticePost, INoticePostCreate } from './notice';

// ── Audit ──────────────────────────────────────────────
export type {
  IAuditAction,
  ILogExportRequest,
  AuditLogUserRef,
  AuditLogRow,
  AuditLogsListResponse,
  IAuditLog,
} from './audit';
export {
  AUDIT_ACTIONS,
  auditActionSchema,
  logExportSchema,
  auditLogUserRefSchema,
  auditLogRowSchema,
  auditLogsListResponseSchema,
} from './audit';

// ── Export ─────────────────────────────────────────────
export type {
  IExportFormat,
  IExportRequest,
  ExportResource,
  IExportLogPayload,
} from './export';

// ── Attendance ─────────────────────────────────────────
export type {
  AttendanceStatus,
  AttendanceMethod,
  LeaveStatus,
  AttendancePopulatedRow,
  AttendanceListResponse,
  IAttendanceRecord,
  IAttendanceSummary,
  IAttendanceTodayResponse,
  IAttendanceCheckInRequest,
  IAttendanceCheckOutRequest,
  IAttendanceManualCreate,
  IAttendanceUpdate,
  IAttendancePopulatedRecord,
  IAttendanceDayCounts,
  IAttendanceSummaryResponse,
  IAttendanceRangeQuery,
  ILeaveApplication,
  ILeaveApplicationCreate,
} from './attendance';
export {
  ATTENDANCE_STATUSES,
  attendanceStatusSchema,
  ATTENDANCE_METHODS,
  attendanceMethodSchema,
  LEAVE_STATUSES,
  leaveStatusSchema,
  attendanceCheckInSchema,
  attendanceCheckOutSchema,
  attendanceManualCreateSchema,
  attendanceUpdateSchema,
  attendancePopulatedRecordSchema,
  attendanceListResponseSchema,
  attendanceDayCountsSchema,
  attendanceSummaryResponseSchema,
} from './attendance';

// ── SSE ────────────────────────────────────────────────
export type { SSEEventType, SSEMessage } from './sse';

// ── Asset ──────────────────────────────────────────────
export type { AssetCategory, AssetStatus, IAsset, IAssetCreate, IAssetUpdate } from './asset';

// ── Guardian ───────────────────────────────────────────
export type {
  GuardianRelation,
  IGuardian,
  IGuardianCreate,
  IGuardianWardSummary,
} from './guardian';

// ── Washing Machine ────────────────────────────────────
export type {
  WashingMachineStatus,
  IWashingMachine,
  IWashingMachineCreate,
  IWashingMachineUpdate,
  IWashingMachineClaim,
  IWashingMachineStatusUpdate,
} from './washingMachine';

// ── Health ─────────────────────────────────────────────
export type { HealthDbStatus, HealthOverallStatus, IHealthResponse } from './health';
