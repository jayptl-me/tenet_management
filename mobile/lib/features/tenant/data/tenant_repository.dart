import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/models/user.dart';
import '../../../core/network/api_client.dart';
import '../../../core/network/api_exception.dart';
import '../../auth/providers/auth_provider.dart';
import '../../shared/models/models.dart';
import '../../visitor/models/models.dart';
import '../models/models.dart';

final tenantRepositoryProvider = Provider<TenantRepository>(
  (ref) => TenantRepository(ref.watch(apiClientProvider)),
);

class TenantRepository {
  TenantRepository(this._api);
  final ApiClient _api;

  Future<List<Invoice>> myInvoices() async {
    final data = await _api.getJson<dynamic>('invoices/my', parse: (d) => d);
    return _asMapList(data).map(Invoice.fromJson).toList();
  }

  Future<List<Payment>> myPayments() async {
    final data = await _api.getJson<dynamic>('payments/my', parse: (d) => d);
    return _asMapList(data).map(Payment.fromJson).toList();
  }

  Future<List<Complaint>> myComplaints() async {
    final data = await _api.getJson<dynamic>('complaints/my', parse: (d) => d);
    return _asMapList(data).map(Complaint.fromJson).toList();
  }

  Future<void> createComplaint({
    required String roomId,
    required String title,
    required String description,
    required String category,
    required String priority,
    List<String>? photos,
  }) async {
    await _api.postJson<void>(
      'complaints',
      body: {
        'roomId': roomId,
        'title': title,
        'description': description,
        'category': category,
        'priority': priority,
        if (photos != null && photos.isNotEmpty) 'photos': photos,
      },
      parse: (_) {},
    );
  }

  Future<void> appendComplaintPhotos(
    String complaintId,
    List<String> photos,
  ) async {
    await _api.postJson<void>(
      'complaints/$complaintId/photos',
      body: {'photos': photos},
      parse: (_) {},
    );
  }

  Future<void> submitUtr({
    required String invoiceId,
    required String utrNumber,
    String? screenshotUrl,
  }) async {
    await _api.postJson<void>(
      'payments/submit-utr',
      body: {
        'invoiceId': invoiceId,
        'utrNumber': utrNumber.trim().toUpperCase(),
        if (screenshotUrl != null && screenshotUrl.trim().isNotEmpty)
          'screenshotUrl': screenshotUrl.trim(),
      },
      parse: (_) {},
    );
  }

  /// UPI QR payload for an invoice (`GET payments/qr-code?invoiceId=`).
  Future<PaymentQr?> paymentQrCode(String invoiceId) async {
    final data = await _api.getJson<dynamic>(
      'payments/qr-code',
      query: {'invoiceId': invoiceId},
      parse: (d) => d,
    );
    if (data is Map) {
      return PaymentQr.fromJson(Map<String, dynamic>.from(data));
    }
    return null;
  }

  /// Payment receipt details (`GET payments/:id/receipt`).
  Future<PaymentReceipt?> paymentReceipt(String paymentId) async {
    final data = await _api.getJson<dynamic>(
      'payments/$paymentId/receipt',
      parse: (d) => d,
    );
    if (data is Map) {
      return PaymentReceipt.fromJson(Map<String, dynamic>.from(data));
    }
    return null;
  }

  /// Raw PDF bytes for an invoice (`GET invoices/:id/pdf`).
  Future<List<int>> invoicePdfBytes(String invoiceId) {
    return _api.getBytes('invoices/$invoiceId/pdf');
  }

  Future<Complaint?> complaintDetail(String complaintId) async {
    final data = await _api.getJson<dynamic>(
      'complaints/$complaintId',
      parse: (d) => d,
    );
    if (data is Map) {
      return Complaint.fromJson(Map<String, dynamic>.from(data));
    }
    return null;
  }

  Future<List<Visitor>> myVisitors() async {
    final data = await _api.getJson<dynamic>('visitors/my', parse: (d) => d);
    return _asMapList(data).map(Visitor.fromJson).toList();
  }

  Future<void> createVisitor({
    required String tenantId,
    required String visitorName,
    required String visitorPhone,
    required String purpose,
    required String expectedArrival,
  }) async {
    await _api.postJson<void>(
      'visitors',
      body: {
        'tenantId': tenantId,
        'visitorName': visitorName,
        'visitorPhone': visitorPhone,
        'purpose': purpose,
        'expectedArrival': expectedArrival,
      },
      parse: (_) {},
    );
  }

  Future<List<LaundrySlot>> laundrySlots() async {
    final data = await _api.getJson<dynamic>('laundry-slots', parse: (d) => d);
    return _asMapList(data).map(LaundrySlot.fromJson).toList();
  }

  Future<void> bookLaundry({
    String? tenantId,
    required String slotDate,
    required String slotTime,
    int? items,
    String? notes,
  }) async {
    // Server forces the caller's own tenant for role==tenant; only send an
    // explicit tenantId when provided (admin flows).
    await _api.postJson<void>(
      'laundry-slots',
      body: {
        if (tenantId != null && tenantId.isNotEmpty) 'tenantId': tenantId,
        'slotDate': slotDate,
        'slotTime': slotTime,
        if (items != null) 'items': items,
        if (notes != null && notes.isNotEmpty) 'notes': notes,
      },
      parse: (_) {},
    );
  }

  /// Cancel a booked laundry slot (`POST laundry-slots/:id/cancel`).
  Future<void> cancelLaundrySlot(String slotId) async {
    await _api.postJson<void>(
      'laundry-slots/$slotId/cancel',
      body: const <String, dynamic>{},
      parse: (_) {},
    );
  }

  /// Today's menu. Returns null when none is published (404). Other errors rethrow.
  Future<DailyMenu?> todayMenu() async {
    try {
      final data = await _api.getJson<dynamic>('menus/today', parse: (d) => d);
      if (data is Map) {
        return DailyMenu.fromJson(Map<String, dynamic>.from(data));
      }
      return null;
    } on ApiException catch (e) {
      if (e.statusCode == 404) return null;
      rethrow;
    }
  }

  /// Weekly menus schedule (`GET menus`).
  Future<List<DailyMenu>> weeklyMenus() async {
    final data = await _api.getJson<dynamic>(
      'menus',
      query: {'limit': '14'},
      parse: (d) => d,
    );
    return _asMapList(data).map(DailyMenu.fromJson).toList();
  }

  Future<void> submitMealFeedback({
    required String date,
    required String mealType,
    required int rating,
    String? comment,
    List<String>? categories,
  }) async {
    await _api.postJson<void>(
      'meals/feedback',
      body: {
        'date': date,
        'mealType': mealType,
        'rating': rating,
        if (comment != null) 'comment': comment,
        if (categories != null) 'categories': categories,
      },
      parse: (_) {},
    );
  }

  Future<List<Notice>> notices() async {
    final data = await _api.getJson<dynamic>('notices', parse: (d) => d);
    return _asMapList(data).map(Notice.fromJson).toList();
  }

  Future<TenantProfile?> tenantProfile(String tenantId) async {
    final data =
        await _api.getJson<dynamic>('tenants/$tenantId', parse: (d) => d);
    if (data is Map) {
      return TenantProfile.fromJson(Map<String, dynamic>.from(data));
    }
    return null;
  }

  /// Self-service profile update (`PATCH tenants/me/profile`).
  /// Only phone and emergencyContact are accepted by the API for tenants.
  Future<TenantProfile?> updateMyProfile({
    String? phone,
    EmergencyContact? emergencyContact,
  }) async {
    final data = await _api.patchJson<dynamic>(
      'tenants/me/profile',
      body: {
        if (phone != null && phone.isNotEmpty) 'phone': phone,
        if (emergencyContact != null)
          'emergencyContact': emergencyContact.toJson(),
      },
      parse: (d) => d,
    );
    if (data is Map) {
      return TenantProfile.fromJson(Map<String, dynamic>.from(data));
    }
    return null;
  }

  /// Tenant self-service KYC upload (`POST tenants/me/documents`).
  /// [docType] is "aadhaar", "passport", "voter_id", "driving_license", or "photo".
  Future<String?> uploadKycDocument(
    List<int> bytes,
    String filename,
    String docType, {
    String? idNumberMasked,
    bool? consentGiven,
  }) async {
    final fields = <String, String>{'docType': docType};
    if (idNumberMasked != null && idNumberMasked.trim().isNotEmpty) {
      fields['idNumberMasked'] = idNumberMasked.trim();
    }
    if (consentGiven != null) {
      fields['consentGiven'] = consentGiven.toString();
    }
    final data = await _api.postMultipart(
      'tenants/me/documents',
      files: [
        MultipartUploadFile(
          fieldName: 'file',
          bytes: bytes,
          filename: filename,
        ),
      ],
      fields: fields,
    );
    if (data is Map) {
      final url = data['url'];
      if (url is String && url.isNotEmpty) return url;
    }
    return null;
  }

  // -- Invoice detail --------------------------------------
  Future<Invoice?> invoiceDetail(String invoiceId) async {
    final data =
        await _api.getJson<dynamic>('invoices/$invoiceId', parse: (d) => d);
    if (data is Map) {
      return Invoice.fromJson(Map<String, dynamic>.from(data));
    }
    return null;
  }

  // -- Meal feedback history -------------------------------
  Future<List<MealFeedback>> myMealFeedback() async {
    final data =
        await _api.getJson<dynamic>('meals/feedback/my', parse: (d) => d);
    return _asMapList(data).map(MealFeedback.fromJson).toList();
  }

  // -- Leaves ----------------------------------------------
  Future<List<LeaveApplication>> myLeaves() async {
    final data = await _api.getJson<dynamic>('leaves/my', parse: (d) => d);
    return _asMapList(data).map(LeaveApplication.fromJson).toList();
  }

  Future<void> createLeave({
    required String tenantId,
    required String fromDate,
    required String toDate,
    required String reason,
  }) async {
    await _api.postJson<void>(
      'leaves',
      body: {
        'tenantId': tenantId,
        'fromDate': fromDate,
        'toDate': toDate,
        'reason': reason,
      },
      parse: (_) {},
    );
  }

  /// Withdraw a pending leave (`POST leaves/:id/cancel`).
  Future<void> cancelLeave(String leaveId) async {
    await _api.postJson<void>(
      'leaves/$leaveId/cancel',
      body: const <String, dynamic>{},
      parse: (_) {},
    );
  }

  // -- Attendance ------------------------------------------
  Future<List<AttendanceRecord>> myAttendance({
    String? fromDate,
    String? toDate,
    String? status,
    int limit = 100,
  }) async {
    final data = await _api.getJson<dynamic>(
      'attendance/my',
      query: {
        'limit': limit,
        if (fromDate != null && fromDate.isNotEmpty) 'fromDate': fromDate,
        if (toDate != null && toDate.isNotEmpty) 'toDate': toDate,
        if (status != null && status.isNotEmpty) 'status': status,
      },
      parse: (d) => d,
    );
    return _asMapList(data).map(AttendanceRecord.fromJson).toList();
  }

  Future<AttendanceSummary> attendanceSummary({
    required String fromDate,
    required String toDate,
  }) async {
    final data = await _api.getJson<dynamic>(
      'attendance/summary',
      query: {'fromDate': fromDate, 'toDate': toDate},
      parse: (d) => d,
    );
    if (data is Map) {
      return AttendanceSummary.fromJson(Map<String, dynamic>.from(data));
    }
    return const AttendanceSummary();
  }

  Future<AttendanceRecord?> checkIn(String tenantId) async {
    final data = await _api.postJson<dynamic>(
      'attendance/check-in',
      body: {'tenantId': tenantId, 'method': 'app'},
      parse: (d) => d,
    );
    if (data is Map) {
      return AttendanceRecord.fromJson(Map<String, dynamic>.from(data));
    }
    return null;
  }

  Future<AttendanceRecord?> checkOut(String tenantId) async {
    final data = await _api.postJson<dynamic>(
      'attendance/check-out',
      body: {'tenantId': tenantId},
      parse: (d) => d,
    );
    if (data is Map) {
      return AttendanceRecord.fromJson(Map<String, dynamic>.from(data));
    }
    return null;
  }

  // -- Notifications ---------------------------------------
  /// Unread count from `GET notifications/unread-count`.
  Future<int> unreadNotificationCount() async {
    final data = await _api.getJson<dynamic>(
      'notifications/unread-count',
      parse: (d) => d,
    );
    if (data is Map) {
      final count = data['count'];
      if (count is int) return count;
      if (count is num) return count.toInt();
    }
    return 0;
  }

  /// Portal history (includes read). API derives [isRead] from unreadBy.
  Future<List<NotificationItem>> myNotifications({String? userId}) async {
    final data = await _api.getJson<dynamic>('notifications', parse: (d) => d);
    return _asMapList(data)
        .map((n) => NotificationItem.fromJson(n, userId: userId))
        .toList();
  }

  Future<void> markNotificationRead(String notificationId) async {
    await _api.patchJson<void>(
      'notifications/$notificationId/read',
      body: const <String, dynamic>{},
      parse: (_) {},
    );
  }

  Future<void> markAllNotificationsRead() async {
    await _api.patchJson<void>(
      'notifications/read-all',
      body: const <String, dynamic>{},
      parse: (_) {},
    );
  }

  // -- Washing Machines ------------------------------------
  /// Fetch all machines on a floor with status/user info.
  Future<FloorWashingMachines?> floorWashingMachines(String floorId) async {
    final data = await _api.getJson<dynamic>(
      'washing-machines/floor/$floorId',
      parse: (d) => d,
    );
    if (data is Map) {
      return FloorWashingMachines.fromJson(Map<String, dynamic>.from(data));
    }
    return null;
  }

  /// Tenant-scoped machine list. The API auto-scopes to the caller's floor,
  /// so this is a single round trip (no auth/me -> tenant -> room hops).
  Future<List<WashingMachine>> myWashingMachines() async {
    final data = await _api.getJson<dynamic>(
      'washing-machines',
      parse: (d) => d,
    );
    if (data is Map && data['data'] is List) {
      return _asMapList(data['data']).map(WashingMachine.fromJson).toList();
    }
    return _asMapList(data).map(WashingMachine.fromJson).toList();
  }

  /// Claim a washing machine (sets timer).
  Future<void> claimWashingMachine(
    String machineId, {
    int? timerDuration,
  }) async {
    await _api.postJson<void>(
      'washing-machines/$machineId/claim',
      body: {
        if (timerDuration != null) 'timerDuration': timerDuration,
      },
      parse: (_) {},
    );
  }

  /// Release a claimed washing machine.
  Future<void> releaseWashingMachine(String machineId) async {
    await _api.postJson<void>(
      'washing-machines/$machineId/release',
      body: const <String, dynamic>{},
      parse: (_) {},
    );
  }

  // -- Facility / Services Health --------------------------
  /// Fetch health of services/amenities (Wi-Fi, water, lift, etc.) on a floor.
  /// API returns { services: [...], totalRooms } -- unwrap the list.
  Future<List<FacilityService>> floorServices(String floorId) async {
    final data = await _api.getJson<dynamic>(
      'services/floor/$floorId/with-complaints',
      parse: (d) => d,
    );
    if (data is Map && data['services'] is List) {
      return _asMapList(data['services']).map(FacilityService.fromJson).toList();
    }
    return _asMapList(data).map(FacilityService.fromJson).toList();
  }

  // -- Electricity Submeter Readings -----------------------
  /// Fetch room submeter readings and tenant share calculation.
  Future<ElectricityReadingsResponse?> myElectricityReadings({
    String? month,
  }) async {
    final data = await _api.getJson<dynamic>(
      'electricity/my',
      query: {if (month != null && month.isNotEmpty) 'month': month},
      parse: (d) => d,
    );
    if (data is Map) {
      return ElectricityReadingsResponse.fromJson(
        Map<String, dynamic>.from(data),
      );
    }
    return null;
  }

  /// Current authenticated user profile from `GET auth/me`.
  Future<AppUser?> myAuthProfile() async {
    final data = await _api.getJson<dynamic>('auth/me', parse: (d) => d);
    if (data is Map) {
      return AppUser.fromJson(Map<String, dynamic>.from(data));
    }
    return null;
  }

  /// Resolve the tenant's floor ID from their profile -> room.
  /// Accepts tenantId to avoid redundant API calls when already known.
  Future<String?> myFloorId([String? tenantId]) async {
    final tid = tenantId;
    if (tid == null || tid.isEmpty) {
      final me = await myAuthProfile();
      if (me == null) return null;
      final t = me.tenantId;
      if (t == null || t.isEmpty) return null;
      return myFloorId(t);
    }
    final profile =
        await _api.getJson<dynamic>('tenants/$tid', parse: (d) => d);
    if (profile is! Map) return null;
    final roomId = profile['roomId']?.toString();
    if (roomId == null || roomId.isEmpty) return null;
    final room = await _api.getJson<dynamic>('rooms/$roomId', parse: (d) => d);
    if (room is! Map) return null;
    return room['floorId']?.toString();
  }

  /// Fetch complete room details (beds, roommates, room amenities, photos) for the tenant.
  Future<RoomDetails?> myRoomDetails([String? tenantId]) async {
    String? tid = tenantId;
    if (tid == null || tid.isEmpty) {
      final me = await myAuthProfile();
      tid = me?.tenantId;
    }
    if (tid == null || tid.isEmpty) return null;
    final profile =
        await _api.getJson<dynamic>('tenants/$tid', parse: (d) => d);
    if (profile is! Map) return null;
    final roomData = profile['room'];
    String? roomId;
    if (roomData is Map && roomData['_id'] != null) {
      roomId = roomData['_id'].toString();
    } else if (profile['roomId'] != null) {
      roomId = profile['roomId'].toString();
    }
    if (roomId == null || roomId.isEmpty) return null;
    final room = await _api.getJson<dynamic>('rooms/$roomId', parse: (d) => d);
    if (room is! Map) return null;
    final result = Map<String, dynamic>.from(room);
    result['myBedId'] = profile['bedId']?.toString();
    result['myMoveInDate'] = profile['moveInDate'];
    result['myMonthlyRent'] = profile['monthlyRent'];
    result['myDepositPaid'] = profile['depositPaid'];
    result['myTenantId'] = tid;
    return RoomDetails.fromJson(result);
  }

  List<Map<String, dynamic>> _asMapList(dynamic data) {
    if (data is List) {
      return data
          .whereType<Map<dynamic, dynamic>>()
          .map((e) => Map<String, dynamic>.from(e))
          .toList();
    }
    return const [];
  }
}
