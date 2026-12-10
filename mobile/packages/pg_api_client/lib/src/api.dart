//
// AUTO-GENERATED FILE, DO NOT MODIFY!
//

import 'package:dio/dio.dart';
import 'package:pg_api_client/src/auth/api_key_auth.dart';
import 'package:pg_api_client/src/auth/basic_auth.dart';
import 'package:pg_api_client/src/auth/bearer_auth.dart';
import 'package:pg_api_client/src/auth/oauth.dart';
import 'package:pg_api_client/src/api/app_config_api.dart';
import 'package:pg_api_client/src/api/assets_api.dart';
import 'package:pg_api_client/src/api/attendance_api.dart';
import 'package:pg_api_client/src/api/audit_logs_api.dart';
import 'package:pg_api_client/src/api/auth_api.dart';
import 'package:pg_api_client/src/api/complaints_api.dart';
import 'package:pg_api_client/src/api/dashboard_api.dart';
import 'package:pg_api_client/src/api/electricity_api.dart';
import 'package:pg_api_client/src/api/enquiries_api.dart';
import 'package:pg_api_client/src/api/floors_api.dart';
import 'package:pg_api_client/src/api/guardians_api.dart';
import 'package:pg_api_client/src/api/invoices_api.dart';
import 'package:pg_api_client/src/api/jobs_api.dart';
import 'package:pg_api_client/src/api/laundry_api.dart';
import 'package:pg_api_client/src/api/leaves_api.dart';
import 'package:pg_api_client/src/api/meals_api.dart';
import 'package:pg_api_client/src/api/menus_api.dart';
import 'package:pg_api_client/src/api/notices_api.dart';
import 'package:pg_api_client/src/api/notifications_api.dart';
import 'package:pg_api_client/src/api/payments_api.dart';
import 'package:pg_api_client/src/api/rooms_api.dart';
import 'package:pg_api_client/src/api/sse_api.dart';
import 'package:pg_api_client/src/api/services_api.dart';
import 'package:pg_api_client/src/api/system_api.dart';
import 'package:pg_api_client/src/api/tenants_api.dart';
import 'package:pg_api_client/src/api/visitors_api.dart';
import 'package:pg_api_client/src/api/washing_machines_api.dart';

class PgApiClient {
  static const String basePath = r'http://localhost';

  final Dio dio;
  PgApiClient({
    Dio? dio,
    String? basePathOverride,
    List<Interceptor>? interceptors,
  })  : 
        this.dio = dio ??
            Dio(BaseOptions(
              baseUrl: basePathOverride ?? basePath,
              connectTimeout: const Duration(milliseconds: 5000),
              receiveTimeout: const Duration(milliseconds: 3000),
            )) {
    if (interceptors == null) {
      this.dio.interceptors.addAll([
        OAuthInterceptor(),
        BasicAuthInterceptor(),
        BearerAuthInterceptor(),
        ApiKeyAuthInterceptor(),
      ]);
    } else {
      this.dio.interceptors.addAll(interceptors);
    }
  }

  void setOAuthToken(String name, String token) {
    if (this.dio.interceptors.any((i) => i is OAuthInterceptor)) {
      (this.dio.interceptors.firstWhere((i) => i is OAuthInterceptor) as OAuthInterceptor).tokens[name] = token;
    }
  }

  void setBearerAuth(String name, String token) {
    if (this.dio.interceptors.any((i) => i is BearerAuthInterceptor)) {
      (this.dio.interceptors.firstWhere((i) => i is BearerAuthInterceptor) as BearerAuthInterceptor).tokens[name] = token;
    }
  }

  void setBasicAuth(String name, String username, String password) {
    if (this.dio.interceptors.any((i) => i is BasicAuthInterceptor)) {
      (this.dio.interceptors.firstWhere((i) => i is BasicAuthInterceptor) as BasicAuthInterceptor).authInfo[name] = BasicAuthInfo(username, password);
    }
  }

  void setApiKey(String name, String apiKey) {
    if (this.dio.interceptors.any((i) => i is ApiKeyAuthInterceptor)) {
      (this.dio.interceptors.firstWhere((element) => element is ApiKeyAuthInterceptor) as ApiKeyAuthInterceptor).apiKeys[name] = apiKey;
    }
  }

  /// Get AppConfigApi instance, base route and serializer can be overridden by a given but be careful,
  /// by doing that all interceptors will not be executed
  AppConfigApi getAppConfigApi() {
    return AppConfigApi(dio);
  }

  /// Get AssetsApi instance, base route and serializer can be overridden by a given but be careful,
  /// by doing that all interceptors will not be executed
  AssetsApi getAssetsApi() {
    return AssetsApi(dio);
  }

  /// Get AttendanceApi instance, base route and serializer can be overridden by a given but be careful,
  /// by doing that all interceptors will not be executed
  AttendanceApi getAttendanceApi() {
    return AttendanceApi(dio);
  }

  /// Get AuditLogsApi instance, base route and serializer can be overridden by a given but be careful,
  /// by doing that all interceptors will not be executed
  AuditLogsApi getAuditLogsApi() {
    return AuditLogsApi(dio);
  }

  /// Get AuthApi instance, base route and serializer can be overridden by a given but be careful,
  /// by doing that all interceptors will not be executed
  AuthApi getAuthApi() {
    return AuthApi(dio);
  }

  /// Get ComplaintsApi instance, base route and serializer can be overridden by a given but be careful,
  /// by doing that all interceptors will not be executed
  ComplaintsApi getComplaintsApi() {
    return ComplaintsApi(dio);
  }

  /// Get DashboardApi instance, base route and serializer can be overridden by a given but be careful,
  /// by doing that all interceptors will not be executed
  DashboardApi getDashboardApi() {
    return DashboardApi(dio);
  }

  /// Get ElectricityApi instance, base route and serializer can be overridden by a given but be careful,
  /// by doing that all interceptors will not be executed
  ElectricityApi getElectricityApi() {
    return ElectricityApi(dio);
  }

  /// Get EnquiriesApi instance, base route and serializer can be overridden by a given but be careful,
  /// by doing that all interceptors will not be executed
  EnquiriesApi getEnquiriesApi() {
    return EnquiriesApi(dio);
  }

  /// Get FloorsApi instance, base route and serializer can be overridden by a given but be careful,
  /// by doing that all interceptors will not be executed
  FloorsApi getFloorsApi() {
    return FloorsApi(dio);
  }

  /// Get GuardiansApi instance, base route and serializer can be overridden by a given but be careful,
  /// by doing that all interceptors will not be executed
  GuardiansApi getGuardiansApi() {
    return GuardiansApi(dio);
  }

  /// Get InvoicesApi instance, base route and serializer can be overridden by a given but be careful,
  /// by doing that all interceptors will not be executed
  InvoicesApi getInvoicesApi() {
    return InvoicesApi(dio);
  }

  /// Get JobsApi instance, base route and serializer can be overridden by a given but be careful,
  /// by doing that all interceptors will not be executed
  JobsApi getJobsApi() {
    return JobsApi(dio);
  }

  /// Get LaundryApi instance, base route and serializer can be overridden by a given but be careful,
  /// by doing that all interceptors will not be executed
  LaundryApi getLaundryApi() {
    return LaundryApi(dio);
  }

  /// Get LeavesApi instance, base route and serializer can be overridden by a given but be careful,
  /// by doing that all interceptors will not be executed
  LeavesApi getLeavesApi() {
    return LeavesApi(dio);
  }

  /// Get MealsApi instance, base route and serializer can be overridden by a given but be careful,
  /// by doing that all interceptors will not be executed
  MealsApi getMealsApi() {
    return MealsApi(dio);
  }

  /// Get MenusApi instance, base route and serializer can be overridden by a given but be careful,
  /// by doing that all interceptors will not be executed
  MenusApi getMenusApi() {
    return MenusApi(dio);
  }

  /// Get NoticesApi instance, base route and serializer can be overridden by a given but be careful,
  /// by doing that all interceptors will not be executed
  NoticesApi getNoticesApi() {
    return NoticesApi(dio);
  }

  /// Get NotificationsApi instance, base route and serializer can be overridden by a given but be careful,
  /// by doing that all interceptors will not be executed
  NotificationsApi getNotificationsApi() {
    return NotificationsApi(dio);
  }

  /// Get PaymentsApi instance, base route and serializer can be overridden by a given but be careful,
  /// by doing that all interceptors will not be executed
  PaymentsApi getPaymentsApi() {
    return PaymentsApi(dio);
  }

  /// Get RoomsApi instance, base route and serializer can be overridden by a given but be careful,
  /// by doing that all interceptors will not be executed
  RoomsApi getRoomsApi() {
    return RoomsApi(dio);
  }

  /// Get SSEApi instance, base route and serializer can be overridden by a given but be careful,
  /// by doing that all interceptors will not be executed
  SSEApi getSSEApi() {
    return SSEApi(dio);
  }

  /// Get ServicesApi instance, base route and serializer can be overridden by a given but be careful,
  /// by doing that all interceptors will not be executed
  ServicesApi getServicesApi() {
    return ServicesApi(dio);
  }

  /// Get SystemApi instance, base route and serializer can be overridden by a given but be careful,
  /// by doing that all interceptors will not be executed
  SystemApi getSystemApi() {
    return SystemApi(dio);
  }

  /// Get TenantsApi instance, base route and serializer can be overridden by a given but be careful,
  /// by doing that all interceptors will not be executed
  TenantsApi getTenantsApi() {
    return TenantsApi(dio);
  }

  /// Get VisitorsApi instance, base route and serializer can be overridden by a given but be careful,
  /// by doing that all interceptors will not be executed
  VisitorsApi getVisitorsApi() {
    return VisitorsApi(dio);
  }

  /// Get WashingMachinesApi instance, base route and serializer can be overridden by a given but be careful,
  /// by doing that all interceptors will not be executed
  WashingMachinesApi getWashingMachinesApi() {
    return WashingMachinesApi(dio);
  }
}
