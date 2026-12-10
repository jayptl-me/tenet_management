// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'api_v1_attendance_check_in_post_request.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

ApiV1AttendanceCheckInPostRequest _$ApiV1AttendanceCheckInPostRequestFromJson(
  Map<String, dynamic> json,
) => $checkedCreate('ApiV1AttendanceCheckInPostRequest', json, (
  $checkedConvert,
) {
  $checkKeys(json, requiredKeys: const ['tenantId']);
  final val = ApiV1AttendanceCheckInPostRequest(
    tenantId: $checkedConvert('tenantId', (v) => v as String),
    method: $checkedConvert(
      'method',
      (v) => $enumDecodeNullable(
        _$ApiV1AttendanceCheckInPostRequestMethodEnumEnumMap,
        v,
      ),
    ),
  );
  return val;
});

Map<String, dynamic> _$ApiV1AttendanceCheckInPostRequestToJson(
  ApiV1AttendanceCheckInPostRequest instance,
) => <String, dynamic>{
  'tenantId': instance.tenantId,
  'method':
      ?_$ApiV1AttendanceCheckInPostRequestMethodEnumEnumMap[instance.method],
};

const _$ApiV1AttendanceCheckInPostRequestMethodEnumEnumMap = {
  ApiV1AttendanceCheckInPostRequestMethodEnum.manual: 'manual',
  ApiV1AttendanceCheckInPostRequestMethodEnum.qr: 'qr',
  ApiV1AttendanceCheckInPostRequestMethodEnum.app: 'app',
};
