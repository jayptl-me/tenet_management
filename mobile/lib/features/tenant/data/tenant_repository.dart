import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/network/api_client.dart';
import '../../../core/network/api_exception.dart';
import '../../auth/providers/auth_provider.dart';

final tenantRepositoryProvider = Provider<TenantRepository>(
  (ref) => TenantRepository(ref.watch(apiClientProvider)),
);

String? _imageContentTypeForFilename(String filename) {
  final ext = filename.split('.').last.toLowerCase();
  return switch (ext) {
    'jpg' || 'jpeg' => 'image/jpeg',
    'png' => 'image/png',
    'webp' => 'image/webp',
    _ => null,
  };
}

/// The server's identity-verification notice and this resident's consent state.
///
/// The text and version come from the server so the resident reads exactly the
/// words the record will name. [needsConsent] is true when nothing is stored, or
/// when the stored stamp names an older notice (the resident then consents again).
class IdentityConsentState {
  const IdentityConsentState({
    required this.version,
    required this.text,
    required this.needsConsent,
    this.consentTimestamp,
  });

  final String version;
  final String text;
  final bool needsConsent;
  final DateTime? consentTimestamp;

  factory IdentityConsentState.fromJson(Object? raw) {
    final map = raw is Map ? raw : const {};
    final notice = map['notice'] is Map ? map['notice'] as Map : const {};
    final timestamp = map['consentTimestamp']?.toString();
    return IdentityConsentState(
      version: notice['version']?.toString() ?? '',
      text: notice['text']?.toString() ?? '',
      needsConsent: map['needsConsent'] != false,
      consentTimestamp: timestamp == null ? null : DateTime.tryParse(timestamp),
    );
  }
}

class TenantRepository {
  TenantRepository(this._api);
  final ApiClient _api;

  Future<List<Map<String, dynamic>>> myInvoices({int? limit}) async {
    final data = await _api.getJson(
      'invoices/my',
      query: limit != null ? {'limit': limit} : null,
      parse: (d) => d,
    );
    return _asMapList(data);
  }

  /// Outstanding dues for the signed-in tenant (`GET tenants/me/dues`).
  ///
  /// Every amount in the payload (`totalDue`, `unpaidInvoices[].remaining`) is
  /// computed by the server from the settled payments, so the portal never
  /// derives a balance itself. Returns null when the endpoint is not deployed
  /// (404) so the caller can say so instead of failing the whole screen; any
  /// other failure is rethrown so the caller can offer a retry.
  Future<Map<String, dynamic>?> myDues() async {
    try {
      final data = await _api.getJson('tenants/me/dues', parse: (d) => d);
      if (data is Map) return Map<String, dynamic>.from(data);
      return null;
    } on ApiException catch (e) {
      if (e.statusCode == 404) return null;
      rethrow;
    }
  }

  Future<List<Map<String, dynamic>>> myPayments() async {
    final data = await _api.getJson('payments/my', parse: (d) => d);
    return _asMapList(data);
  }

  Future<List<Map<String, dynamic>>> myComplaints({int? limit}) async {
    final data = await _api.getJson(
      'complaints/my',
      query: limit != null ? {'limit': limit} : null,
      parse: (d) => d,
    );
    return _asMapList(data);
  }

  Future<void> createComplaint({
    required String roomId,
    required String title,
    required String description,
    required String category,
    required String priority,
    List<String>? photos,
  }) async {
    await _api.postJson(
      'complaints',
      body: {
        'roomId': roomId,
        'title': title,
        'description': description,
        'category': category,
        'priority': priority,
        if (photos != null && photos.isNotEmpty) 'photos': photos,
      },
      parse: (_) => null,
    );
  }

  Future<String> uploadComplaintPhoto({
    required String filename,
    required List<int> bytes,
    String? contentType,
  }) async {
    final type =
        contentType ?? _imageContentTypeForFilename(filename) ?? 'image/jpeg';
    final data = await _api.postMultipartBytes(
      'complaints/upload-photo',
      fieldName: 'file',
      filename: filename,
      bytes: bytes,
      contentType: type,
    );
    if (data is Map && data['url'] != null) return data['url'].toString();
    throw StateError('The office did not return the stored photo URL.');
  }

  Future<void> appendComplaintPhotos(
    String complaintId,
    List<String> photos,
  ) async {
    await _api.postJson(
      'complaints/$complaintId/photos',
      body: {'photos': photos},
      parse: (_) => null,
    );
  }

  /// Submit a UTR for an invoice (`POST payments/submit-utr`).
  ///
  /// Returns the payment row the server wrote for the submission. That row
  /// carries the payment id, which is the anchor of the server's receipt
  /// (`GET payments/:id/receipt`): the portal shows the receipt the office
  /// issued instead of claiming the payment locally.
  Future<Map<String, dynamic>?> submitUtr({
    required String invoiceId,
    required String utrNumber,
    String? screenshotUrl,
  }) async {
    return _api.postJson<Map<String, dynamic>?>(
      'payments/submit-utr',
      body: {
        'invoiceId': invoiceId,
        'utrNumber': utrNumber.trim().toUpperCase(),
        if (screenshotUrl != null && screenshotUrl.trim().isNotEmpty)
          'screenshotUrl': screenshotUrl.trim(),
      },
      parse: (d) => d is Map ? Map<String, dynamic>.from(d) : null,
    );
  }

  /// UPI QR payload for an invoice (`GET payments/qr-code?invoiceId=`).
  Future<Map<String, dynamic>?> paymentQrCode(String invoiceId) async {
    try {
      final data = await _api.getJson(
        'payments/qr-code',
        query: {'invoiceId': invoiceId},
        parse: (d) => d,
      );
      if (data is Map) return Map<String, dynamic>.from(data);
      return null;
    } catch (_) {
      return null;
    }
  }

  /// Payment receipt details (`GET payments/:id/receipt`).
  Future<Map<String, dynamic>?> paymentReceipt(String paymentId) async {
    final data = await _api.getJson(
      'payments/$paymentId/receipt',
      parse: (d) => d,
    );
    if (data is Map) return Map<String, dynamic>.from(data);
    return null;
  }

  /// Raw PDF bytes for an invoice (`GET invoices/:id/pdf`).
  Future<List<int>> invoicePdfBytes(String invoiceId) {
    return _api.getBytes('invoices/$invoiceId/pdf');
  }

  Future<Map<String, dynamic>?> complaintDetail(String complaintId) async {
    try {
      final data =
          await _api.getJson('complaints/$complaintId', parse: (d) => d);
      if (data is Map) return Map<String, dynamic>.from(data);
      return null;
    } on ApiException catch (e) {
      if (e.statusCode == 404) return null;
      rethrow;
    }
  }

  Future<List<Map<String, dynamic>>> myVisitors() async {
    final data = await _api.getJson('visitors/my', parse: (d) => d);
    return _asMapList(data);
  }

  Future<void> createVisitor({
    required String tenantId,
    required String visitorName,
    required String visitorPhone,
    required String purpose,
    required String expectedArrival,
  }) async {
    await _api.postJson(
      'visitors',
      body: {
        'tenantId': tenantId,
        'visitorName': visitorName,
        'visitorPhone': visitorPhone,
        'purpose': purpose,
        'expectedArrival': expectedArrival,
      },
      parse: (_) => null,
    );
  }

  Future<List<Map<String, dynamic>>> laundrySlots({
    String? slotDate,
    int? limit,
  }) async {
    final query = <String, dynamic>{
      if (slotDate != null && slotDate.isNotEmpty) 'slotDate': slotDate,
      if (limit != null) 'limit': limit,
    };
    final data = await _api.getJson(
      'laundry-slots',
      query: query.isEmpty ? null : query,
      parse: (d) => d,
    );
    return _asMapList(data);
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
    await _api.postJson(
      'laundry-slots',
      body: {
        if (tenantId != null && tenantId.isNotEmpty) 'tenantId': tenantId,
        'slotDate': slotDate,
        'slotTime': slotTime,
        if (items != null) 'items': items,
        if (notes != null && notes.isNotEmpty) 'notes': notes,
      },
      parse: (_) => null,
    );
  }

  /// Cancel a booked laundry slot (`POST laundry-slots/:id/cancel`).
  Future<void> cancelLaundrySlot(String slotId) async {
    await _api.postJson(
      'laundry-slots/$slotId/cancel',
      body: {},
      parse: (_) => null,
    );
  }

  /// Today's menu. Returns null when none is published (404). Other errors rethrow.
  Future<Map<String, dynamic>?> todayMenu() async {
    try {
      final data = await _api.getJson('menus/today', parse: (d) => d);
      if (data is Map) return Map<String, dynamic>.from(data);
      return null;
    } on ApiException catch (e) {
      if (e.statusCode == 404) return null;
      rethrow;
    }
  }

  /// Weekly menus schedule (`GET menus`).
  Future<List<Map<String, dynamic>>> weeklyMenus() async {
    final data = await _api.getJson(
      'menus',
      query: {'limit': '14'},
      parse: (d) => d,
    );
    return _asMapList(data);
  }

  Future<void> submitMealFeedback({
    required String date,
    required String mealType,
    required int rating,
    String? comment,
    List<String>? categories,
  }) async {
    await _api.postJson(
      'meals/feedback',
      body: {
        'date': date,
        'mealType': mealType,
        'rating': rating,
        if (comment != null) 'comment': comment,
        if (categories != null) 'categories': categories,
      },
      parse: (_) => null,
    );
  }

  Future<List<Map<String, dynamic>>> notices() async {
    final data = await _api.getJson('notices', parse: (d) => d);
    return _asMapList(data);
  }

  Future<Map<String, dynamic>?> tenantProfile(String tenantId) async {
    try {
      final data = await _api.getJson('tenants/$tenantId', parse: (d) => d);
      if (data is Map) return Map<String, dynamic>.from(data);
      return null;
    } on ApiException catch (e) {
      if (e.statusCode == 404) return null;
      rethrow;
    }
  }

  /// Self-service profile update (`PATCH tenants/me/profile`).
  /// Only phone and emergencyContact are accepted by the API for tenants.
  Future<Map<String, dynamic>?> updateMyProfile({
    String? phone,
    Map<String, String>? emergencyContact,
  }) async {
    final data = await _api.patchJson(
      'tenants/me/profile',
      body: {
        if (phone != null && phone.isNotEmpty) 'phone': phone,
        if (emergencyContact != null) 'emergencyContact': emergencyContact,
      },
      parse: (d) => d,
    );
    if (data is Map) return Map<String, dynamic>.from(data);
    return null;
  }

  Future<void> recordAttendanceLocationConsent() async {
    await _api.postJson(
      'tenants/me/attendance-location-consent',
      body: {},
      parse: (_) => null,
    );
  }

  Future<String> myPrivacy() async {
    final data = await _api.getJson('tenants/me/privacy', parse: (d) => d);
    if (data is Map) {
      return data['guardianLeaveSharing']?.toString() ?? 'hidden';
    }
    return 'hidden';
  }

  Future<String> updateMyPrivacy(String guardianLeaveSharing) async {
    final data = await _api.patchJson(
      'tenants/me/privacy',
      body: {'guardianLeaveSharing': guardianLeaveSharing},
      parse: (d) => d,
    );
    if (data is Map) {
      return data['guardianLeaveSharing']?.toString() ?? guardianLeaveSharing;
    }
    return guardianLeaveSharing;
  }

  /// Full privacy state (U3): every category level plus the legacy-review
  /// flag and minor status. Partial PATCHes below send one field only.
  Future<Map<String, dynamic>> myPrivacyState() async {
    final data = await _api.getJson('tenants/me/privacy', parse: (d) => d);
    if (data is Map) return Map<String, dynamic>.from(data);
    return <String, dynamic>{};
  }

  Future<Map<String, dynamic>> updateMyDuesPrivacy(String value) async {
    final data = await _api.patchJson(
      'tenants/me/privacy',
      body: {'guardianDuesSharing': value},
      parse: (d) => d,
    );
    if (data is Map) return Map<String, dynamic>.from(data);
    return {'guardianDuesSharing': value};
  }

  Future<Map<String, dynamic>> updateMyAttendancePrivacy(String value) async {
    final data = await _api.patchJson(
      'tenants/me/privacy',
      body: {'guardianAttendanceSharing': value},
      parse: (d) => d,
    );
    if (data is Map) return Map<String, dynamic>.from(data);
    return {'guardianAttendanceSharing': value};
  }

  Future<List<Map<String, dynamic>>> myGuardians() async {
    final data = await _api.getJson('tenants/me/guardians', parse: (d) => d);
    if (data is Map && data['guardians'] is List) {
      return (data['guardians'] as List)
          .whereType<Map>()
          .map((e) => Map<String, dynamic>.from(e))
          .toList();
    }
    return const [];
  }

  Future<bool> disconnectMyGuardian(String guardianId) async {
    final data = await _api.deleteJson(
      'tenants/me/guardians/$guardianId',
      parse: (d) => d,
    );
    return data is Map;
  }

  /// The identity-verification notice and this resident's consent state.
  /// `GET tenants/me/documents/consent`.
  Future<IdentityConsentState> identityConsentState() async {
    final data =
        await _api.getJson('tenants/me/documents/consent', parse: (d) => d);
    return IdentityConsentState.fromJson(data);
  }

  /// Consent again under the current notice. `POST tenants/me/documents/consent`.
  /// The server stamps its own timestamp and version; the app never supplies them.
  Future<IdentityConsentState> recordIdentityConsent() async {
    final data = await _api.postJson(
      'tenants/me/documents/consent',
      parse: (d) => d,
    );
    return IdentityConsentState.fromJson(data);
  }

  /// Tenant self-service KYC upload (`POST tenants/me/documents`).
  /// [docType] is "aadhaar", "passport", "voter_id", "driving_license", or "photo".
  ///
  /// There is no `consentGiven` flag here on purpose: the server reads the stored
  /// consent record, which [recordIdentityConsent] writes. A body boolean never
  /// counted and the server ignores one.
  Future<String?> uploadKycDocument(
    String filePath,
    String docType, {
    String? idNumberMasked,
  }) async {
    final fields = <String, String>{'docType': docType};
    if (idNumberMasked != null && idNumberMasked.trim().isNotEmpty) {
      fields['idNumberMasked'] = idNumberMasked.trim();
    }
    final data = await _api.postMultipart(
      'tenants/me/documents',
      files: [('file', filePath)],
      fields: fields,
    );
    if (data is Map) {
      final url = data['url'];
      if (url is String && url.isNotEmpty) return url;
    }
    return null;
  }

  // ── Invoice detail ──────────────────────────────────────
  Future<Map<String, dynamic>?> invoiceDetail(String invoiceId) async {
    final data = await _api.getJson('invoices/$invoiceId', parse: (d) => d);
    if (data is Map) return Map<String, dynamic>.from(data);
    return null;
  }

  // ── Meal feedback history ───────────────────────────────
  Future<List<Map<String, dynamic>>> myMealFeedback() async {
    final data = await _api.getJson('meals/feedback/my', parse: (d) => d);
    return _asMapList(data);
  }

  // ── Leaves ──────────────────────────────────────────────
  Future<List<Map<String, dynamic>>> myLeaves() async {
    final data = await _api.getJson('leaves/my', parse: (d) => d);
    return _asMapList(data);
  }

  Future<void> createLeave({
    required String tenantId,
    required String fromDate,
    required String toDate,
    required String reason,
  }) async {
    await _api.postJson(
      'leaves',
      body: {
        'tenantId': tenantId,
        'fromDate': fromDate,
        'toDate': toDate,
        'reason': reason,
      },
      parse: (_) => null,
    );
  }

  /// Withdraw a pending leave (`POST leaves/:id/cancel`).
  Future<void> cancelLeave(String leaveId) async {
    await _api.postJson(
      'leaves/$leaveId/cancel',
      body: {},
      parse: (_) => null,
    );
  }

  // ── Attendance ──────────────────────────────────────────
  Future<List<Map<String, dynamic>>> myAttendance({
    String? fromDate,
    String? toDate,
    String? status,
    int limit = 100,
  }) async {
    final data = await _api.getJson(
      'attendance/my',
      query: {
        'limit': limit,
        if (fromDate != null && fromDate.isNotEmpty) 'fromDate': fromDate,
        if (toDate != null && toDate.isNotEmpty) 'toDate': toDate,
        if (status != null && status.isNotEmpty) 'status': status,
      },
      parse: (d) => d,
    );
    return _asMapList(data);
  }

  Future<Map<String, dynamic>> attendanceSummary({
    required String fromDate,
    required String toDate,
  }) async {
    final data = await _api.getJson(
      'attendance/summary',
      query: {'fromDate': fromDate, 'toDate': toDate},
      parse: (d) => d,
    );
    if (data is Map) return Map<String, dynamic>.from(data);
    return const {};
  }

  Future<Map<String, dynamic>?> checkIn(
    String tenantId, {
    Map<String, dynamic>? location,
  }) async {
    final data = await _api.postJson(
      'attendance/check-in',
      body: {
        'tenantId': tenantId,
        'method': 'app',
        if (location != null) 'location': location,
      },
      parse: (d) => d,
    );
    if (data is Map) return Map<String, dynamic>.from(data);
    return null;
  }

  Future<Map<String, dynamic>?> checkOut(
    String tenantId, {
    Map<String, dynamic>? location,
  }) async {
    final data = await _api.postJson(
      'attendance/check-out',
      body: {
        'tenantId': tenantId,
        if (location != null) 'location': location,
      },
      parse: (d) => d,
    );
    if (data is Map) return Map<String, dynamic>.from(data);
    return null;
  }

  // ── Notifications ───────────────────────────────────────
  /// Unread count from `GET notifications/unread-count`.
  Future<int> unreadNotificationCount() async {
    final data =
        await _api.getJson('notifications/unread-count', parse: (d) => d);
    if (data is Map) {
      final count = data['count'];
      if (count is int) return count;
      if (count is num) return count.toInt();
    }
    return 0;
  }

  /// Portal history (includes read). API derives [isRead] from unreadBy.
  Future<List<Map<String, dynamic>>> myNotifications({String? userId}) async {
    final data = await _api.getJson('notifications', parse: (d) => d);
    return _asMapList(data)
        .map((n) => _withNotificationReadState(n, userId))
        .toList();
  }

  Future<void> markNotificationRead(String notificationId) async {
    await _api.patchJson(
      'notifications/$notificationId/read',
      body: {},
      parse: (_) => null,
    );
  }

  Future<void> markAllNotificationsRead() async {
    await _api.patchJson(
      'notifications/read-all',
      body: {},
      parse: (_) => null,
    );
  }

  /// F2: derive isRead from unreadBy membership when API omits the field.
  Map<String, dynamic> _withNotificationReadState(
    Map<String, dynamic> n,
    String? userId,
  ) {
    final out = Map<String, dynamic>.from(n);
    if (out['isRead'] is bool) return out;
    if (userId == null || userId.isEmpty) {
      out['isRead'] = false;
      return out;
    }
    final unreadBy = out['unreadBy'];
    final unreadIds = <String>[];
    if (unreadBy is List) {
      for (final id in unreadBy) {
        unreadIds.add(id.toString());
      }
    }
    out['isRead'] = !unreadIds.contains(userId);
    return out;
  }

  // ── Washing Machines ────────────────────────────────────
  /// Fetch all machines on a floor with status/user info.
  Future<Map<String, dynamic>?> floorWashingMachines(String floorId) async {
    final data = await _api.getJson(
      'washing-machines/floor/$floorId',
      parse: (d) => d,
    );
    if (data is Map) return Map<String, dynamic>.from(data);
    return null;
  }

  /// Tenant-scoped machine list. The API auto-scopes to the caller's floor,
  /// so this is a single round trip (no auth/me -> tenant -> room hops).
  Future<List<Map<String, dynamic>>> myWashingMachines() async {
    final data = await _api.getJson(
      'washing-machines',
      parse: (d) => d,
    );
    if (data is Map && data['data'] is List) {
      return _asMapList(data['data']);
    }
    return _asMapList(data);
  }

  /// Claim a washing machine (sets timer).
  Future<void> claimWashingMachine(String machineId,
      {int? timerDuration}) async {
    await _api.postJson(
      'washing-machines/$machineId/claim',
      body: {
        if (timerDuration != null) 'timerDuration': timerDuration,
      },
      parse: (_) => null,
    );
  }

  /// Release a claimed washing machine.
  Future<void> releaseWashingMachine(String machineId) async {
    await _api.postJson(
      'washing-machines/$machineId/release',
      body: {},
      parse: (_) => null,
    );
  }

  // -- Facility / Services Health --------------------------
  /// Fetch health of services/amenities (Wi-Fi, water, lift, etc.) on a floor.
  /// API returns { services: [...], totalRooms } — unwrap the list.
  Future<List<Map<String, dynamic>>> floorServices(String floorId) async {
    final data = await _api.getJson(
      'services/floor/$floorId/with-complaints',
      parse: (d) => d,
    );
    if (data is Map && data['services'] is List) {
      return _asMapList(data['services']);
    }
    return _asMapList(data);
  }

  // -- Electricity Submeter Readings -----------------------
  /// Fetch room submeter readings and tenant share calculation.
  Future<Map<String, dynamic>?> myElectricityReadings({String? month}) async {
    final data = await _api.getJson(
      'electricity/my',
      query: {if (month != null && month.isNotEmpty) 'month': month},
      parse: (d) => d,
    );
    if (data is Map) return Map<String, dynamic>.from(data);
    return null;
  }

  /// Raw auth/me response (for tenantId resolution).
  Future<Map<String, dynamic>?> myAuthProfile() async {
    try {
      final data = await _api.getJson('auth/me', parse: (d) => d);
      if (data is Map) return Map<String, dynamic>.from(data);
      return null;
    } catch (_) {
      return null;
    }
  }

  /// Resolve the tenant's floor ID from their profile.
  /// Extracts `floorId` directly from the populated `room` field returned by
  /// `GET tenants/:id`, avoiding a separate `GET rooms/:id` hop whenever
  /// `room` is populated.
  Future<String?> myFloorId([String? tenantId]) async {
    try {
      final tid = tenantId;
      if (tid == null || tid.isEmpty) {
        final me = await myAuthProfile();
        if (me == null) return null;
        final t = me['tenantId']?.toString();
        if (t == null || t.isEmpty) return null;
        return await myFloorId(t);
      }
      final profile = await _api.getJson('tenants/$tid', parse: (d) => d);
      if (profile is! Map) return null;

      final roomData = profile['room'];
      if (roomData is Map) {
        final directFloorId = roomData['floorId']?.toString();
        if (directFloorId != null && directFloorId.isNotEmpty) {
          return directFloorId;
        }
        final floorData = roomData['floor'];
        if (floorData is Map) {
          final nestedId =
              floorData['_id']?.toString() ?? floorData['id']?.toString();
          if (nestedId != null && nestedId.isNotEmpty) {
            return nestedId;
          }
        }
      }

      final profileFloorId = profile['floorId']?.toString();
      if (profileFloorId != null && profileFloorId.isNotEmpty) {
        return profileFloorId;
      }

      // Legacy fallback if the backend did not populate `room`.
      final roomId = (roomData is Map
              ? (roomData['_id']?.toString() ?? roomData['id']?.toString())
              : null) ??
          profile['roomId']?.toString();
      if (roomId == null || roomId.isEmpty) return null;
      final room = await _api.getJson('rooms/$roomId', parse: (d) => d);
      if (room is! Map) return null;
      return room['floorId']?.toString();
    } catch (_) {
      return null;
    }
  }

  /// Fetch room details (`GET rooms/:roomId`) directly and attach optional
  /// resident stay metadata when provided from cached tenant context.
  Future<Map<String, dynamic>?> roomDetails(
    String roomId, {
    String? tenantId,
    String? bedId,
    dynamic moveInDate,
    num? monthlyRent,
    num? depositPaid,
  }) async {
    final room = await _api.getJson('rooms/$roomId', parse: (d) => d);
    if (room is! Map) return null;
    final result = Map<String, dynamic>.from(room);
    if (bedId != null) result['myBedId'] = bedId;
    if (moveInDate != null) result['myMoveInDate'] = moveInDate;
    if (monthlyRent != null) result['myMonthlyRent'] = monthlyRent;
    if (depositPaid != null) result['myDepositPaid'] = depositPaid;
    if (tenantId != null) result['myTenantId'] = tenantId;
    return result;
  }

  /// Fetch complete room details (beds, roommates, room amenities, photos) for the tenant.
  Future<Map<String, dynamic>?> myRoomDetails([String? tenantId]) async {
    String? tid = tenantId;
    if (tid == null || tid.isEmpty) {
      final me = await myAuthProfile();
      tid = me?['tenantId']?.toString();
    }
    if (tid == null || tid.isEmpty) return null;
    final profile = await _api.getJson('tenants/$tid', parse: (d) => d);
    if (profile is! Map) return null;
    final roomData = profile['room'];
    String? roomId;
    if (roomData is Map && roomData['_id'] != null) {
      roomId = roomData['_id'].toString();
    } else if (profile['roomId'] != null) {
      roomId = profile['roomId'].toString();
    }
    if (roomId == null || roomId.isEmpty) return null;
    return roomDetails(
      roomId,
      tenantId: tid,
      bedId: profile['bedId']?.toString(),
      moveInDate: profile['moveInDate'],
      monthlyRent: profile['monthlyRent'] as num?,
      depositPaid: profile['depositPaid'] as num?,
    );
  }

  List<Map<String, dynamic>> _asMapList(dynamic data) {
    if (data is List) {
      return data
          .whereType<Map>()
          .map((e) => Map<String, dynamic>.from(e))
          .toList();
    }
    return const [];
  }
}
