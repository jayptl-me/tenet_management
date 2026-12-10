// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'api_v1_attendance_check_out_post_request.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

ApiV1AttendanceCheckOutPostRequest _$ApiV1AttendanceCheckOutPostRequestFromJson(
  Map<String, dynamic> json,
) => $checkedCreate('ApiV1AttendanceCheckOutPostRequest', json, (
  $checkedConvert,
) {
  $checkKeys(json, requiredKeys: const ['tenantId']);
  final val = ApiV1AttendanceCheckOutPostRequest(
    tenantId: $checkedConvert('tenantId', (v) => v as String),
  );
  return val;
});

Map<String, dynamic> _$ApiV1AttendanceCheckOutPostRequestToJson(
  ApiV1AttendanceCheckOutPostRequest instance,
) => <String, dynamic>{'tenantId': instance.tenantId};
