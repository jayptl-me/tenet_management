import 'package:pg_api_client/src/model/api_v1_app_config_put_request.dart';
import 'package:pg_api_client/src/model/api_v1_app_config_put_request_address.dart';
import 'package:pg_api_client/src/model/api_v1_app_config_put_request_amenity_definitions_inner.dart';
import 'package:pg_api_client/src/model/api_v1_app_config_put_request_features.dart';
import 'package:pg_api_client/src/model/api_v1_app_config_put_request_room_pricing.dart';
import 'package:pg_api_client/src/model/api_v1_app_config_put_request_social_links.dart';
import 'package:pg_api_client/src/model/api_v1_app_config_put_request_testimonials_inner.dart';
import 'package:pg_api_client/src/model/api_v1_app_config_put_request_theme.dart';
import 'package:pg_api_client/src/model/api_v1_app_config_put_request_theme_fonts.dart';
import 'package:pg_api_client/src/model/api_v1_assets_id_put_request.dart';
import 'package:pg_api_client/src/model/api_v1_assets_post_request.dart';
import 'package:pg_api_client/src/model/api_v1_attendance_check_in_post_request.dart';
import 'package:pg_api_client/src/model/api_v1_attendance_check_out_post_request.dart';
import 'package:pg_api_client/src/model/api_v1_attendance_id_put_request.dart';
import 'package:pg_api_client/src/model/api_v1_attendance_manual_post_request.dart';
import 'package:pg_api_client/src/model/api_v1_audit_logs_log_export_post_request.dart';
import 'package:pg_api_client/src/model/api_v1_auth_forgot_password_post_request.dart';
import 'package:pg_api_client/src/model/api_v1_auth_login_post_request.dart';
import 'package:pg_api_client/src/model/api_v1_auth_password_put_request.dart';
import 'package:pg_api_client/src/model/api_v1_auth_refresh_post_request.dart';
import 'package:pg_api_client/src/model/api_v1_auth_reset_password_post_request.dart';
import 'package:pg_api_client/src/model/api_v1_complaints_id_photos_post_request.dart';
import 'package:pg_api_client/src/model/api_v1_complaints_id_put_request.dart';
import 'package:pg_api_client/src/model/api_v1_complaints_id_status_put_request.dart';
import 'package:pg_api_client/src/model/api_v1_complaints_post_request.dart';
import 'package:pg_api_client/src/model/api_v1_electricity_id_put_request.dart';
import 'package:pg_api_client/src/model/api_v1_electricity_post_request.dart';
import 'package:pg_api_client/src/model/api_v1_electricity_post_request_room_entries_inner.dart';
import 'package:pg_api_client/src/model/api_v1_enquiries_id_put_request.dart';
import 'package:pg_api_client/src/model/api_v1_enquiries_id_status_put_request.dart';
import 'package:pg_api_client/src/model/api_v1_enquiries_post_request.dart';
import 'package:pg_api_client/src/model/api_v1_floors_id_put_request.dart';
import 'package:pg_api_client/src/model/api_v1_floors_post_request.dart';
import 'package:pg_api_client/src/model/api_v1_floors_post_request_amenities.dart';
import 'package:pg_api_client/src/model/api_v1_floors_post_request_amenity_counts_inner.dart';
import 'package:pg_api_client/src/model/api_v1_guardians_id_put_request.dart';
import 'package:pg_api_client/src/model/api_v1_guardians_post_request.dart';
import 'package:pg_api_client/src/model/api_v1_invoices_generate_bulk_post_request.dart';
import 'package:pg_api_client/src/model/api_v1_invoices_generate_single_post_request.dart';
import 'package:pg_api_client/src/model/api_v1_invoices_generate_single_post_request_line_items_inner.dart';
import 'package:pg_api_client/src/model/api_v1_invoices_id_put_request.dart';
import 'package:pg_api_client/src/model/api_v1_laundry_slots_id_put_request.dart';
import 'package:pg_api_client/src/model/api_v1_laundry_slots_post_request.dart';
import 'package:pg_api_client/src/model/api_v1_leaves_id_reject_put_request.dart';
import 'package:pg_api_client/src/model/api_v1_leaves_post_request.dart';
import 'package:pg_api_client/src/model/api_v1_meals_feedback_post_request.dart';
import 'package:pg_api_client/src/model/api_v1_meals_id_put_request.dart';
import 'package:pg_api_client/src/model/api_v1_meals_post_request.dart';
import 'package:pg_api_client/src/model/api_v1_menus_post_request.dart';
import 'package:pg_api_client/src/model/api_v1_menus_post_request_meals.dart';
import 'package:pg_api_client/src/model/api_v1_menus_post_request_meals_breakfast_inner.dart';
import 'package:pg_api_client/src/model/api_v1_notices_id_put_request.dart';
import 'package:pg_api_client/src/model/api_v1_notices_post_request.dart';
import 'package:pg_api_client/src/model/api_v1_notifications_id_put_request.dart';
import 'package:pg_api_client/src/model/api_v1_notifications_post_request.dart';
import 'package:pg_api_client/src/model/api_v1_payments_id_put_request.dart';
import 'package:pg_api_client/src/model/api_v1_payments_id_verify_post_request.dart';
import 'package:pg_api_client/src/model/api_v1_payments_id_void_post_request.dart';
import 'package:pg_api_client/src/model/api_v1_payments_offline_post_request.dart';
import 'package:pg_api_client/src/model/api_v1_payments_submit_utr_post_request.dart';
import 'package:pg_api_client/src/model/api_v1_payments_verify_utr_payment_id_post_request.dart';
import 'package:pg_api_client/src/model/api_v1_rooms_id_put_request.dart';
import 'package:pg_api_client/src/model/api_v1_rooms_post_request.dart';
import 'package:pg_api_client/src/model/api_v1_rooms_post_request_room_amenities_inner.dart';
import 'package:pg_api_client/src/model/api_v1_services_id_full_put_request.dart';
import 'package:pg_api_client/src/model/api_v1_services_id_put_request.dart';
import 'package:pg_api_client/src/model/api_v1_services_post_request.dart';
import 'package:pg_api_client/src/model/api_v1_tenants_id_put_request.dart';
import 'package:pg_api_client/src/model/api_v1_tenants_id_put_request_user.dart';
import 'package:pg_api_client/src/model/api_v1_tenants_id_reinstate_post_request.dart';
import 'package:pg_api_client/src/model/api_v1_tenants_me_profile_patch_request.dart';
import 'package:pg_api_client/src/model/api_v1_tenants_post_request.dart';
import 'package:pg_api_client/src/model/api_v1_tenants_post_request_emergency_contact.dart';
import 'package:pg_api_client/src/model/api_v1_tenants_post_request_verification_profile.dart';
import 'package:pg_api_client/src/model/api_v1_tenants_post_request_verification_profile_local_references_inner.dart';
import 'package:pg_api_client/src/model/api_v1_tenants_post_request_verification_profile_occupation.dart';
import 'package:pg_api_client/src/model/api_v1_tenants_post_request_verification_profile_permanent_address.dart';
import 'package:pg_api_client/src/model/api_v1_visitors_id_put_request.dart';
import 'package:pg_api_client/src/model/api_v1_visitors_post_request.dart';
import 'package:pg_api_client/src/model/api_v1_washing_machines_id_claim_post_request.dart';
import 'package:pg_api_client/src/model/api_v1_washing_machines_id_put_request.dart';
import 'package:pg_api_client/src/model/api_v1_washing_machines_post_request.dart';
import 'package:pg_api_client/src/model/error_detail.dart';
import 'package:pg_api_client/src/model/error_response.dart';
import 'package:pg_api_client/src/model/health_response.dart';
import 'package:pg_api_client/src/model/paginated_response.dart';
import 'package:pg_api_client/src/model/pagination_meta.dart';
import 'package:pg_api_client/src/model/success_response.dart';

final _regList = RegExp(r'^List<(.*)>$');
final _regSet = RegExp(r'^Set<(.*)>$');
final _regMap = RegExp(r'^Map<String,(.*)>$');

  ReturnType deserialize<ReturnType, BaseType>(dynamic value, String targetType, {bool growable= true}) {
      switch (targetType) {
        case 'String':
          return '$value' as ReturnType;
        case 'int':
          return (value is int ? value : int.parse('$value')) as ReturnType;
        case 'bool':
          if (value is bool) {
            return value as ReturnType;
          }
          final valueString = '$value'.toLowerCase();
          return (valueString == 'true' || valueString == '1') as ReturnType;
        case 'double':
          return (value is double ? value : double.parse('$value')) as ReturnType;
        case 'ApiV1AppConfigPutRequest':
          return ApiV1AppConfigPutRequest.fromJson(value as Map<String, dynamic>) as ReturnType;
        case 'ApiV1AppConfigPutRequestAddress':
          return ApiV1AppConfigPutRequestAddress.fromJson(value as Map<String, dynamic>) as ReturnType;
        case 'ApiV1AppConfigPutRequestAmenityDefinitionsInner':
          return ApiV1AppConfigPutRequestAmenityDefinitionsInner.fromJson(value as Map<String, dynamic>) as ReturnType;
        case 'ApiV1AppConfigPutRequestFeatures':
          return ApiV1AppConfigPutRequestFeatures.fromJson(value as Map<String, dynamic>) as ReturnType;
        case 'ApiV1AppConfigPutRequestRoomPricing':
          return ApiV1AppConfigPutRequestRoomPricing.fromJson(value as Map<String, dynamic>) as ReturnType;
        case 'ApiV1AppConfigPutRequestSocialLinks':
          return ApiV1AppConfigPutRequestSocialLinks.fromJson(value as Map<String, dynamic>) as ReturnType;
        case 'ApiV1AppConfigPutRequestTestimonialsInner':
          return ApiV1AppConfigPutRequestTestimonialsInner.fromJson(value as Map<String, dynamic>) as ReturnType;
        case 'ApiV1AppConfigPutRequestTheme':
          return ApiV1AppConfigPutRequestTheme.fromJson(value as Map<String, dynamic>) as ReturnType;
        case 'ApiV1AppConfigPutRequestThemeFonts':
          return ApiV1AppConfigPutRequestThemeFonts.fromJson(value as Map<String, dynamic>) as ReturnType;
        case 'ApiV1AssetsIdPutRequest':
          return ApiV1AssetsIdPutRequest.fromJson(value as Map<String, dynamic>) as ReturnType;
        case 'ApiV1AssetsPostRequest':
          return ApiV1AssetsPostRequest.fromJson(value as Map<String, dynamic>) as ReturnType;
        case 'ApiV1AttendanceCheckInPostRequest':
          return ApiV1AttendanceCheckInPostRequest.fromJson(value as Map<String, dynamic>) as ReturnType;
        case 'ApiV1AttendanceCheckOutPostRequest':
          return ApiV1AttendanceCheckOutPostRequest.fromJson(value as Map<String, dynamic>) as ReturnType;
        case 'ApiV1AttendanceIdPutRequest':
          return ApiV1AttendanceIdPutRequest.fromJson(value as Map<String, dynamic>) as ReturnType;
        case 'ApiV1AttendanceManualPostRequest':
          return ApiV1AttendanceManualPostRequest.fromJson(value as Map<String, dynamic>) as ReturnType;
        case 'ApiV1AuditLogsLogExportPostRequest':
          return ApiV1AuditLogsLogExportPostRequest.fromJson(value as Map<String, dynamic>) as ReturnType;
        case 'ApiV1AuthForgotPasswordPostRequest':
          return ApiV1AuthForgotPasswordPostRequest.fromJson(value as Map<String, dynamic>) as ReturnType;
        case 'ApiV1AuthLoginPostRequest':
          return ApiV1AuthLoginPostRequest.fromJson(value as Map<String, dynamic>) as ReturnType;
        case 'ApiV1AuthPasswordPutRequest':
          return ApiV1AuthPasswordPutRequest.fromJson(value as Map<String, dynamic>) as ReturnType;
        case 'ApiV1AuthRefreshPostRequest':
          return ApiV1AuthRefreshPostRequest.fromJson(value as Map<String, dynamic>) as ReturnType;
        case 'ApiV1AuthResetPasswordPostRequest':
          return ApiV1AuthResetPasswordPostRequest.fromJson(value as Map<String, dynamic>) as ReturnType;
        case 'ApiV1ComplaintsIdPhotosPostRequest':
          return ApiV1ComplaintsIdPhotosPostRequest.fromJson(value as Map<String, dynamic>) as ReturnType;
        case 'ApiV1ComplaintsIdPutRequest':
          return ApiV1ComplaintsIdPutRequest.fromJson(value as Map<String, dynamic>) as ReturnType;
        case 'ApiV1ComplaintsIdStatusPutRequest':
          return ApiV1ComplaintsIdStatusPutRequest.fromJson(value as Map<String, dynamic>) as ReturnType;
        case 'ApiV1ComplaintsPostRequest':
          return ApiV1ComplaintsPostRequest.fromJson(value as Map<String, dynamic>) as ReturnType;
        case 'ApiV1ElectricityIdPutRequest':
          return ApiV1ElectricityIdPutRequest.fromJson(value as Map<String, dynamic>) as ReturnType;
        case 'ApiV1ElectricityPostRequest':
          return ApiV1ElectricityPostRequest.fromJson(value as Map<String, dynamic>) as ReturnType;
        case 'ApiV1ElectricityPostRequestRoomEntriesInner':
          return ApiV1ElectricityPostRequestRoomEntriesInner.fromJson(value as Map<String, dynamic>) as ReturnType;
        case 'ApiV1EnquiriesIdPutRequest':
          return ApiV1EnquiriesIdPutRequest.fromJson(value as Map<String, dynamic>) as ReturnType;
        case 'ApiV1EnquiriesIdStatusPutRequest':
          return ApiV1EnquiriesIdStatusPutRequest.fromJson(value as Map<String, dynamic>) as ReturnType;
        case 'ApiV1EnquiriesPostRequest':
          return ApiV1EnquiriesPostRequest.fromJson(value as Map<String, dynamic>) as ReturnType;
        case 'ApiV1FloorsIdPutRequest':
          return ApiV1FloorsIdPutRequest.fromJson(value as Map<String, dynamic>) as ReturnType;
        case 'ApiV1FloorsPostRequest':
          return ApiV1FloorsPostRequest.fromJson(value as Map<String, dynamic>) as ReturnType;
        case 'ApiV1FloorsPostRequestAmenities':
          return ApiV1FloorsPostRequestAmenities.fromJson(value as Map<String, dynamic>) as ReturnType;
        case 'ApiV1FloorsPostRequestAmenityCountsInner':
          return ApiV1FloorsPostRequestAmenityCountsInner.fromJson(value as Map<String, dynamic>) as ReturnType;
        case 'ApiV1GuardiansIdPutRequest':
          return ApiV1GuardiansIdPutRequest.fromJson(value as Map<String, dynamic>) as ReturnType;
        case 'ApiV1GuardiansPostRequest':
          return ApiV1GuardiansPostRequest.fromJson(value as Map<String, dynamic>) as ReturnType;
        case 'ApiV1InvoicesGenerateBulkPostRequest':
          return ApiV1InvoicesGenerateBulkPostRequest.fromJson(value as Map<String, dynamic>) as ReturnType;
        case 'ApiV1InvoicesGenerateSinglePostRequest':
          return ApiV1InvoicesGenerateSinglePostRequest.fromJson(value as Map<String, dynamic>) as ReturnType;
        case 'ApiV1InvoicesGenerateSinglePostRequestLineItemsInner':
          return ApiV1InvoicesGenerateSinglePostRequestLineItemsInner.fromJson(value as Map<String, dynamic>) as ReturnType;
        case 'ApiV1InvoicesIdPutRequest':
          return ApiV1InvoicesIdPutRequest.fromJson(value as Map<String, dynamic>) as ReturnType;
        case 'ApiV1LaundrySlotsIdPutRequest':
          return ApiV1LaundrySlotsIdPutRequest.fromJson(value as Map<String, dynamic>) as ReturnType;
        case 'ApiV1LaundrySlotsPostRequest':
          return ApiV1LaundrySlotsPostRequest.fromJson(value as Map<String, dynamic>) as ReturnType;
        case 'ApiV1LeavesIdRejectPutRequest':
          return ApiV1LeavesIdRejectPutRequest.fromJson(value as Map<String, dynamic>) as ReturnType;
        case 'ApiV1LeavesPostRequest':
          return ApiV1LeavesPostRequest.fromJson(value as Map<String, dynamic>) as ReturnType;
        case 'ApiV1MealsFeedbackPostRequest':
          return ApiV1MealsFeedbackPostRequest.fromJson(value as Map<String, dynamic>) as ReturnType;
        case 'ApiV1MealsIdPutRequest':
          return ApiV1MealsIdPutRequest.fromJson(value as Map<String, dynamic>) as ReturnType;
        case 'ApiV1MealsPostRequest':
          return ApiV1MealsPostRequest.fromJson(value as Map<String, dynamic>) as ReturnType;
        case 'ApiV1MenusPostRequest':
          return ApiV1MenusPostRequest.fromJson(value as Map<String, dynamic>) as ReturnType;
        case 'ApiV1MenusPostRequestMeals':
          return ApiV1MenusPostRequestMeals.fromJson(value as Map<String, dynamic>) as ReturnType;
        case 'ApiV1MenusPostRequestMealsBreakfastInner':
          return ApiV1MenusPostRequestMealsBreakfastInner.fromJson(value as Map<String, dynamic>) as ReturnType;
        case 'ApiV1NoticesIdPutRequest':
          return ApiV1NoticesIdPutRequest.fromJson(value as Map<String, dynamic>) as ReturnType;
        case 'ApiV1NoticesPostRequest':
          return ApiV1NoticesPostRequest.fromJson(value as Map<String, dynamic>) as ReturnType;
        case 'ApiV1NotificationsIdPutRequest':
          return ApiV1NotificationsIdPutRequest.fromJson(value as Map<String, dynamic>) as ReturnType;
        case 'ApiV1NotificationsPostRequest':
          return ApiV1NotificationsPostRequest.fromJson(value as Map<String, dynamic>) as ReturnType;
        case 'ApiV1PaymentsIdPutRequest':
          return ApiV1PaymentsIdPutRequest.fromJson(value as Map<String, dynamic>) as ReturnType;
        case 'ApiV1PaymentsIdVerifyPostRequest':
          return ApiV1PaymentsIdVerifyPostRequest.fromJson(value as Map<String, dynamic>) as ReturnType;
        case 'ApiV1PaymentsIdVoidPostRequest':
          return ApiV1PaymentsIdVoidPostRequest.fromJson(value as Map<String, dynamic>) as ReturnType;
        case 'ApiV1PaymentsOfflinePostRequest':
          return ApiV1PaymentsOfflinePostRequest.fromJson(value as Map<String, dynamic>) as ReturnType;
        case 'ApiV1PaymentsSubmitUtrPostRequest':
          return ApiV1PaymentsSubmitUtrPostRequest.fromJson(value as Map<String, dynamic>) as ReturnType;
        case 'ApiV1PaymentsVerifyUtrPaymentIdPostRequest':
          return ApiV1PaymentsVerifyUtrPaymentIdPostRequest.fromJson(value as Map<String, dynamic>) as ReturnType;
        case 'ApiV1RoomsIdPutRequest':
          return ApiV1RoomsIdPutRequest.fromJson(value as Map<String, dynamic>) as ReturnType;
        case 'ApiV1RoomsPostRequest':
          return ApiV1RoomsPostRequest.fromJson(value as Map<String, dynamic>) as ReturnType;
        case 'ApiV1RoomsPostRequestRoomAmenitiesInner':
          return ApiV1RoomsPostRequestRoomAmenitiesInner.fromJson(value as Map<String, dynamic>) as ReturnType;
        case 'ApiV1ServicesIdFullPutRequest':
          return ApiV1ServicesIdFullPutRequest.fromJson(value as Map<String, dynamic>) as ReturnType;
        case 'ApiV1ServicesIdPutRequest':
          return ApiV1ServicesIdPutRequest.fromJson(value as Map<String, dynamic>) as ReturnType;
        case 'ApiV1ServicesPostRequest':
          return ApiV1ServicesPostRequest.fromJson(value as Map<String, dynamic>) as ReturnType;
        case 'ApiV1TenantsIdPutRequest':
          return ApiV1TenantsIdPutRequest.fromJson(value as Map<String, dynamic>) as ReturnType;
        case 'ApiV1TenantsIdPutRequestUser':
          return ApiV1TenantsIdPutRequestUser.fromJson(value as Map<String, dynamic>) as ReturnType;
        case 'ApiV1TenantsIdReinstatePostRequest':
          return ApiV1TenantsIdReinstatePostRequest.fromJson(value as Map<String, dynamic>) as ReturnType;
        case 'ApiV1TenantsMeProfilePatchRequest':
          return ApiV1TenantsMeProfilePatchRequest.fromJson(value as Map<String, dynamic>) as ReturnType;
        case 'ApiV1TenantsPostRequest':
          return ApiV1TenantsPostRequest.fromJson(value as Map<String, dynamic>) as ReturnType;
        case 'ApiV1TenantsPostRequestEmergencyContact':
          return ApiV1TenantsPostRequestEmergencyContact.fromJson(value as Map<String, dynamic>) as ReturnType;
        case 'ApiV1TenantsPostRequestVerificationProfile':
          return ApiV1TenantsPostRequestVerificationProfile.fromJson(value as Map<String, dynamic>) as ReturnType;
        case 'ApiV1TenantsPostRequestVerificationProfileLocalReferencesInner':
          return ApiV1TenantsPostRequestVerificationProfileLocalReferencesInner.fromJson(value as Map<String, dynamic>) as ReturnType;
        case 'ApiV1TenantsPostRequestVerificationProfileOccupation':
          return ApiV1TenantsPostRequestVerificationProfileOccupation.fromJson(value as Map<String, dynamic>) as ReturnType;
        case 'ApiV1TenantsPostRequestVerificationProfilePermanentAddress':
          return ApiV1TenantsPostRequestVerificationProfilePermanentAddress.fromJson(value as Map<String, dynamic>) as ReturnType;
        case 'ApiV1VisitorsIdPutRequest':
          return ApiV1VisitorsIdPutRequest.fromJson(value as Map<String, dynamic>) as ReturnType;
        case 'ApiV1VisitorsPostRequest':
          return ApiV1VisitorsPostRequest.fromJson(value as Map<String, dynamic>) as ReturnType;
        case 'ApiV1WashingMachinesIdClaimPostRequest':
          return ApiV1WashingMachinesIdClaimPostRequest.fromJson(value as Map<String, dynamic>) as ReturnType;
        case 'ApiV1WashingMachinesIdPutRequest':
          return ApiV1WashingMachinesIdPutRequest.fromJson(value as Map<String, dynamic>) as ReturnType;
        case 'ApiV1WashingMachinesPostRequest':
          return ApiV1WashingMachinesPostRequest.fromJson(value as Map<String, dynamic>) as ReturnType;
        case 'ErrorDetail':
          return ErrorDetail.fromJson(value as Map<String, dynamic>) as ReturnType;
        case 'ErrorResponse':
          return ErrorResponse.fromJson(value as Map<String, dynamic>) as ReturnType;
        case 'HealthResponse':
          return HealthResponse.fromJson(value as Map<String, dynamic>) as ReturnType;
        case 'PaginatedResponse':
          return PaginatedResponse.fromJson(value as Map<String, dynamic>) as ReturnType;
        case 'PaginationMeta':
          return PaginationMeta.fromJson(value as Map<String, dynamic>) as ReturnType;
        case 'SuccessResponse':
          return SuccessResponse.fromJson(value as Map<String, dynamic>) as ReturnType;
        default:
          RegExpMatch? match;

          if (value is List && (match = _regList.firstMatch(targetType)) != null) {
            targetType = match![1]!; // ignore: parameter_assignments
            return value
              .map<BaseType>((dynamic v) => deserialize<BaseType, BaseType>(v, targetType, growable: growable))
              .toList(growable: growable) as ReturnType;
          }
          if (value is Set && (match = _regSet.firstMatch(targetType)) != null) {
            targetType = match![1]!; // ignore: parameter_assignments
            return value
              .map<BaseType>((dynamic v) => deserialize<BaseType, BaseType>(v, targetType, growable: growable))
              .toSet() as ReturnType;
          }
          if (value is Map && (match = _regMap.firstMatch(targetType)) != null) {
            targetType = match![1]!.trim(); // ignore: parameter_assignments
            return Map<String, BaseType>.fromIterables(
              value.keys as Iterable<String>,
              value.values.map((dynamic v) => deserialize<BaseType, BaseType>(v, targetType, growable: growable)),
            ) as ReturnType;
          }
          break;
    }
    throw Exception('Cannot deserialize');
  }