/**
 * Production-grade API error parser.
 *
 * Parses JSON error responses from the backend into human-readable messages
 * with appropriate context for different user scenarios.
 *
 * All API errors follow the contract: { success: false, error: { code, message, details?, requestId? } }
 */

export interface ParsedError {
  /** Machine-readable error code (e.g. 'CLOUDINARY_UPLOAD_FAILED') */
  code: string;
  /** Human-readable message suitable for toast/alert display */
  message: string;
  /** Field-level validation errors, if any */
  fieldErrors?: Record<string, string[]>;
  /** Request ID for support escalation */
  requestId?: string;
}

/**
 * Standard HTTP status codes mapped to user-friendly default messages.
 */
const STATUS_MESSAGES: Record<number, string> = {
  400: 'The request was invalid. Please check your input and try again.',
  401: 'Your session has expired. Please log in again.',
  403: 'You do not have permission to perform this action.',
  404: 'The requested resource was not found.',
  409: 'This action conflicts with existing data. Please refresh and try again.',
  422: 'The request could not be processed. Please check your input.',
  429: 'You have made too many requests. Please wait a moment and try again.',
  500: 'An unexpected server error occurred. Our team has been notified.',
  503: 'This service is temporarily unavailable. Please try again later.',
};

/**
 * Service-specific human-readable error context.
 * Maps backend error codes to messages that explain what went wrong
 * in a way that tells the user what to do about it.
 */
const CODE_MESSAGES: Record<string, string> = {
  SERVICE_UNAVAILABLE:
    'This feature is not currently available because a required service is not configured. Please contact your administrator.',
  FEATURE_DISABLED: 'This feature is currently disabled. You can enable it from the Settings page.',
  INVALID_CREDENTIALS: 'The email or password you entered is incorrect. Please try again.',
  ACCOUNT_DISABLED: 'Your account has been deactivated. Please contact your administrator.',
  TOKEN_REUSE_DETECTED:
    'Your session was terminated as a security precaution. Please log in again.',
  INVALID_TOKEN: 'Your session has expired. Please log in again.',
  NOT_FOUND: 'The requested item was not found. It may have been deleted.',
  DUPLICATE_FLOOR: 'A floor with this number already exists.',
  DUPLICATE_ROOM: 'A room with this number already exists.',
  BED_OCCUPIED: 'This bed is already occupied by another tenant.',
  SLOT_FULL: 'That laundry time is full. Choose another time.',
  DUPLICATE_SLOT: 'This resident already has a laundry booking at that date and time.',
  FUTURE_DATE_INVALID:
    'Meal feedback can only be recorded for today or a day that has already happened.',
  PAST_DATE: 'A menu for a past day cannot be created or changed.',
  DUPLICATE_MENU: 'A menu for this date already exists.',
  BEDS_OCCUPIED_ON_DOWNSIZE:
    'Cannot reduce sharing type while beds are occupied. Move or check out tenants first, then try again.',
  UNPAID_INVOICES:
    'Checkout is blocked by unpaid invoices. Settle or cancel outstanding invoices first.',
  UNRESOLVED_PAYMENTS:
    'Checkout is blocked by payments pending verification or marked overdue. Resolve them first.',
  ACTIVE_TENANTS:
    'This room still has active tenants. Move or check out all occupants before deactivating.',
  FLOOR_HAS_ROOMS:
    'This floor still has rooms assigned. Remove or reassign rooms before deleting the floor.',
  LEAVE_NOT_PENDING:
    'Only pending leave applications can be deleted. Approved or rejected leaves stay on record.',
  ALREADY_CHECKED_OUT: 'This tenant has already been checked out.',
  TENANT_NOT_FOUND: 'The tenant could not be found.',
  ROOM_NOT_FOUND: 'The room could not be found. It may have been deleted.',
  FLOOR_NOT_FOUND: 'The floor could not be found. It may have been deleted.',
  VALIDATION_ERROR: 'Please check the highlighted fields and correct any errors.',
  INVALID_INPUT: 'The value you entered is not valid. Please check and try again.',
  BILL_LOCKED: 'This electricity bill is locked (finalized or distributed) and cannot be edited.',
  BILL_NOT_FINALIZED: 'This bill must be finalized before charges can be distributed to invoices.',
  INVALID_BILL_STATUS:
    'Only draft bills can be finalized. Someone may have already changed this bill.',
  BILL_ALREADY_DISTRIBUTED:
    'Distributed bills cannot be deleted. Contact support if a correction is needed.',
  DUPLICATE_BILL:
    'A bill for this month already exists. Each month can only have one electricity bill.',
  UPLOAD_FAILED: 'The upload could not be completed. Please try again.',
};

function isSafeUserMessage(message: string): boolean {
  if (message.length > 180) return false;
  return !/(mongoose|mongodb|objectid|cast to|validation failed|ECONN|ENOTFOUND|undefined|null pointer|stack trace|TypeError|ReferenceError|Path `)/i.test(
    message,
  );
}

function backendMessageOrFallback(
  backendMessage: string | undefined,
  code: string,
  status: number,
): string {
  if (CODE_MESSAGES[code]) return CODE_MESSAGES[code];
  if (backendMessage && isSafeUserMessage(backendMessage)) return backendMessage;
  return STATUS_MESSAGES[status] ?? 'An unexpected error occurred. Please try again.';
}

/**
 * Parse any error thrown during an API call and return a structured ParsedError.
 *
 * Usage:
 *   try {
 *     const data = await api.get('tenants').json();
 *   } catch (err) {
 *     const parsed = parseApiError(err);
 *     toast.error(parsed.message);
 *   }
 */
export async function parseApiError(error: unknown): Promise<ParsedError> {
  // HTTP errors from ky (has response property)
  if (
    error &&
    typeof error === 'object' &&
    'response' in error &&
    error.response instanceof Response
  ) {
    const res = error.response as Response;
    const status = res.status;

    try {
      const body = (await res.json()) as {
        success: boolean;
        error?: {
          code?: string;
          message?: string;
          details?: { fields?: Record<string, string[]> };
          requestId?: string;
        };
      };

      if (body?.error) {
        const code = body.error.code ?? (status === 403 ? 'FORBIDDEN' : `HTTP_${status}`);
        const backendMessage = body.error.message;
        // Use context-aware message: specific code translation → backend message → status default
        const message = backendMessageOrFallback(backendMessage, code, status);

        return {
          code,
          message,
          fieldErrors: body.error.details?.fields,
          requestId: body.error.requestId,
        };
      }
    } catch {
      // JSON parsing failed — use status-based fallback
    }

    return {
      code: `HTTP_${status}`,
      message: STATUS_MESSAGES[status] ?? `Request failed with status ${status}.`,
    };
  }

  // Network errors (fetch throws TypeError)
  if (error instanceof TypeError && error.message === 'Failed to fetch') {
    return {
      code: 'NETWORK_ERROR',
      message:
        'Unable to connect to the office. Please check your internet connection and try again.',
    };
  }

  // ky TimeoutError
  if (error instanceof Error && error.name === 'TimeoutError') {
    return {
      code: 'TIMEOUT',
      message:
        'The request timed out. The office may be waking up from sleep mode. Please wait a moment and try again.',
    };
  }

  // A page can translate a server failure into one human message and throw it
  // as a plain Error; keep that message instead of hiding it behind the generic.
  if (error instanceof Error && error.message) {
    return {
      code: 'ERROR',
      message: error.message,
    };
  }

  // Generic fallback
  return {
    code: 'UNKNOWN_ERROR',
    message: 'An unexpected error occurred. Please try again.',
  };
}
