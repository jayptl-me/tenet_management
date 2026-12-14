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
export type { AmenityCount, IFloor, IFloorCreate } from './floor';

// ── Room ───────────────────────────────────────────────
export type { SharingType, IBed, IRoom, IRoomCreate, IRoomWithOccupants } from './room';

// ── Tenant ─────────────────────────────────────────────
export type {
  ITenantDocuments,
  IEmergencyContact,
  ITenant,
  ITenantCreate,
  ITenantCreateResponse,
  ITenantTransfer,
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
export type { IElectricityBillStatus, IRoomReading, IElectricityBill } from './electricity';

// ── Complaint ──────────────────────────────────────────
export type {
  IComplaintCategory,
  IComplaintPriority,
  IComplaintStatus,
  IComplaint,
  IComplaintCreate,
  IComplaintStatusUpdate,
} from './complaint';

// ── Service ────────────────────────────────────────────
export type {
  IServiceType,
  IServiceStatus,
  IServiceStatusDoc,
  IServiceStatusUpdate,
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
export type { IAuditAction, IAuditLog } from './audit';

// ── Export ─────────────────────────────────────────────
export type { IExportFormat, IExportRequest, ExportResource, ExportProfile } from './export';
export { EXPORT_RESOURCES } from './export';

// ── Attendance ─────────────────────────────────────────
export type {
  AttendanceStatus,
  AttendanceMethod,
  LeaveStatus,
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

// ── SSE ────────────────────────────────────────────────
export { SSE_EVENT_TYPES } from './sse';
export type { SSEEventType, SSEMessage } from './sse';

// ── API Keys ───────────────────────────────────────────
export { API_KEY_SCOPES } from './apiKey';
export type { ApiKeyScope, IApiKey, IApiKeyCreate, IApiKeyCreateResponse } from './apiKey';

// ── Webhooks ───────────────────────────────────────────
export { WEBHOOK_DELIVERY_STATUSES } from './webhook';
export type {
  WebhookDeliveryStatus,
  IWebhookSubscription,
  IWebhookSubscriptionCreate,
  IWebhookSubscriptionCreateResponse,
  IWebhookAttempt,
  IWebhookDelivery,
} from './webhook';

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

// ── Module contracts ───────────────────────────────────
export { LAYOUT_ARCHETYPES } from './contracts/module';
export type {
  CanonicalLoop,
  ContractLayout,
  ContractNextBestAction,
  ContractNotification,
  ContractProvenance,
  ContractRuleId,
  ContractStateMachine,
  ContractStatus,
  ContractTruthEntry,
  LayoutArchetype,
  ModuleContract,
  NextBestAction,
  StatusEntryPoint,
} from './contracts/module';
export { PAYMENTS_CONTRACT } from './contracts/payments';
export { KNOWN_BASELINE } from './contracts/baseline';
export type { KnownBaselineEntry } from './contracts/baseline';

// ── Regional Profile & Formatters ────────────────────────
export type {
  RegionalPresetKey,
  PhoneValidationMode,
  PaymentRailType,
  IdentityDocType,
  ITaxIdLabels,
  ILocalAuthorityConfig,
  IRegionalProfile,
  IPaymentRailConfig,
  CurrencyFormatOptions,
} from './regional';
export {
  ALL_IDENTITY_DOC_TYPES,
  IDENTITY_DOC_LABELS,
  getIdentityDocLabel,
  REGIONAL_PRESETS,
  DEFAULT_REGIONAL_PROFILE,
  DEFAULT_PAYMENT_RAIL,
  getDefaultPaymentRailForPreset,
  isValidBcp47Locale,
  isValidIsoCurrency,
  isValidRegexPattern,
  resolveRegionalProfile,
  resolvePaymentRail,
  normalizePhoneNumber,
  isValidPhoneNumber,
  getPhoneErrorMessage,
  getPhonePlaceholder,
  isValidPostalCode,
  getPostalCodeErrorMessage,
  getCurrencySymbol,
  formatCurrencyAmount,
  formatRegionalDate,
  formatRegionalMonth,
} from './regional';

// ── Lifecycle vocabulary ─────────────────────────────────
export {
  DOMAINS,
  isLifecycleDomain,
  lifecycleAnchorIndex,
  lifecycleBranches,
  lifecycleFor,
  lifecycleSpine,
} from './lifecycle';
export type {
  LifecycleActor,
  LifecycleDomain,
  LifecycleKind,
  LifecycleSpec,
  LifecycleStep,
} from './lifecycle';
