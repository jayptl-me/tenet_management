import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../features/guardian/providers/guardian_providers.dart';
import '../../features/tenant/providers/tenant_providers.dart';
import '../../features/visitor/providers/visitor_providers.dart';

/// Invalidates all session-scoped Riverpod data caches across tenant, guardian,
/// and visitor portals so a subsequent user never sees prior session data.
void invalidateAllSessionProviders(Ref ref) {
  // Tenant domain providers
  ref.invalidate(tenantProfileProvider);
  ref.invalidate(tenantInvoicesProvider);
  ref.invalidate(tenantInvoiceDetailProvider);
  ref.invalidate(tenantPaymentsProvider);
  ref.invalidate(tenantPaymentQrProvider);
  ref.invalidate(tenantComplaintsProvider);
  ref.invalidate(tenantComplaintDetailProvider);
  ref.invalidate(tenantUnreadNotificationsCountProvider);
  ref.invalidate(tenantNotificationsProvider);
  ref.invalidate(tenantRoomDetailsProvider);
  ref.invalidate(tenantServicesProvider);
  ref.invalidate(tenantWashingMachinesProvider);
  ref.invalidate(tenantElectricityProvider);
  ref.invalidate(tenantLaundrySlotsProvider);
  ref.invalidate(tenantLeavesProvider);
  ref.invalidate(tenantMealsProvider);
  ref.invalidate(tenantMealFeedbackProvider);
  ref.invalidate(tenantAttendanceProvider);
  ref.invalidate(tenantNoticesProvider);

  // Guardian domain providers
  ref.invalidate(guardianWardProvider);
  ref.invalidate(guardianWardAttendanceProvider);
  ref.invalidate(guardianNoticesProvider);

  // Visitor domain providers
  ref.invalidate(myVisitorsProvider);
  ref.invalidate(visitorDetailProvider);
}
