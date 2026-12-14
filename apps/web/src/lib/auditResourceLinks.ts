/** One entry of an admin resource's write trail. */
export interface AuditEntry {
  _id: string;
  action: string;
  resource?: string;
  resourceId?: string;
  details?: Record<string, unknown>;
  timestamp?: string;
  userId?: { _id?: string; name?: string; role?: string } | null;
}

const OBJECT_ID_REGEX = /^[a-f\d]{24}$/i;

/** Returns true when a value is a 24-character hexadecimal MongoDB ObjectId. */
export function isObjectId(value: string | null | undefined): value is string {
  return typeof value === 'string' && OBJECT_ID_REGEX.test(value.trim());
}

/** Static admin routes that do not require an entity ID segment. */
const SINGLETON_RESOURCE_ROUTES: Record<string, string> = {
  settings: '/settings',
  export: '/export',
};

/** Audit resources that never map to an admin detail route. */
const NON_LINKABLE_RESOURCES = new Set(['user', 'auth']);

/** Audit resource names mapped to their admin detail route prefix. */
const ENTITY_ROUTE_PREFIXES: Record<string, string> = {
  tenant: '/tenants',
  payment: '/payments',
  invoice: '/invoices',
  complaint: '/complaints',
  service: '/services',
  washing_machine: '/washing-machines',
  notice: '/notices',
  notification: '/notifications',
  visitor: '/visitors',
  asset: '/assets',
  guardian: '/guardians',
  room: '/rooms',
  floor: '/floors',
  attendance: '/attendance',
  electricity: '/electricity',
  leave_application: '/leaves',
  leave: '/leaves',
  laundry_slot: '/laundry',
  meal_feedback: '/meals',
  menu: '/menus',
  daily_menu: '/menus',
  enquiry: '/enquiries',
};

/** Known audit detail payload keys mapped to their audit resource name. */
const DETAIL_KEY_TO_RESOURCE: Record<string, string> = {
  tenantId: 'tenant',
  roomId: 'room',
  fromRoomId: 'room',
  toRoomId: 'room',
  previousRoomId: 'room',
  newRoomId: 'room',
  floorId: 'floor',
  fromFloorId: 'floor',
  toFloorId: 'floor',
  paymentId: 'payment',
  invoiceId: 'invoice',
  complaintId: 'complaint',
  serviceId: 'service',
  assetId: 'asset',
  guardianId: 'guardian',
  visitorId: 'visitor',
  noticeId: 'notice',
  notificationId: 'notification',
  enquiryId: 'enquiry',
  leaveId: 'leave',
  leaveApplicationId: 'leave_application',
  washingMachineId: 'washing_machine',
  machineId: 'washing_machine',
  laundrySlotId: 'laundry_slot',
  slotId: 'laundry_slot',
  menuId: 'menu',
  dailyMenuId: 'daily_menu',
  attendanceId: 'attendance',
  electricityId: 'electricity',
  mealFeedbackId: 'meal_feedback',
};

/**
 * Resolve an audit log's (resource, resourceId) pair to its admin detail route.
 * Returns null for non-linkable resources (`user`, `auth`), unknown resources,
 * or non-ObjectId placeholder values on ID-based routes.
 */
export function resolveAuditResourceHref(
  resource: string,
  resourceId?: string | null,
): string | null {
  const normalized = resource.trim().toLowerCase();
  if (!normalized || NON_LINKABLE_RESOURCES.has(normalized)) {
    return null;
  }

  const singletonRoute = SINGLETON_RESOURCE_ROUTES[normalized];
  if (singletonRoute) {
    return singletonRoute;
  }

  const prefix = ENTITY_ROUTE_PREFIXES[normalized];
  if (!prefix) {
    return null;
  }

  if (!isObjectId(resourceId)) {
    return null;
  }

  return `${prefix}/${resourceId.trim()}`;
}

/**
 * Resolve a known reference key from an audit entry's `details` object
 * (such as `tenantId`, `roomId`, `floorId`, `paymentId`, `invoiceId`)
 * to its admin detail route when the value is a valid ObjectId.
 */
export function resolveAuditDetailKeyHref(key: string, value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const resource = DETAIL_KEY_TO_RESOURCE[key];
  if (!resource) return null;
  return resolveAuditResourceHref(resource, value);
}
