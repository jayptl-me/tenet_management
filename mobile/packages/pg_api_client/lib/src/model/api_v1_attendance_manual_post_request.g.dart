// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'api_v1_attendance_manual_post_request.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

ApiV1AttendanceManualPostRequest _$ApiV1AttendanceManualPostRequestFromJson(
  Map<String, dynamic> json,
) => $checkedCreate('ApiV1AttendanceManualPostRequest', json, (
  $checkedConvert,
) {
  $checkKeys(json, requiredKeys: const ['tenantId', 'date', 'status']);
  final val = ApiV1AttendanceManualPostRequest(
    tenantId: $checkedConvert('tenantId', (v) => v as String),
    date: $checkedConvert('date', (v) => v as String),
    status: $checkedConvert(
      'status',
      (v) =>
          $enumDecode(_$ApiV1AttendanceManualPostRequestStatusEnumEnumMap, v),
    ),
    checkIn: $checkedConvert('checkIn', (v) => v as String?),
    checkOut: $checkedConvert('checkOut', (v) => v as String?),
    method: $checkedConvert(
      'method',
      (v) => $enumDecodeNullable(
        _$ApiV1AttendanceManualPostRequestMethodEnumEnumMap,
        v,
      ),
    ),
    notes: $checkedConvert('notes', (v) => v as String?),
  );
  return val;
});

Map<String, dynamic> _$ApiV1AttendanceManualPostRequestToJson(
  ApiV1AttendanceManualPostRequest instance,
) => <String, dynamic>{
  'tenantId': instance.tenantId,
  'date': instance.date,
  'status':
      _$ApiV1AttendanceManualPostRequestStatusEnumEnumMap[instance.status]!,
  'checkIn': ?instance.checkIn,
  'checkOut': ?instance.checkOut,
  'method':
      ?_$ApiV1AttendanceManualPostRequestMethodEnumEnumMap[instance.method],
  'notes': ?instance.notes,
};

const _$ApiV1AttendanceManualPostRequestStatusEnumEnumMap = {
  ApiV1AttendanceManualPostRequestStatusEnum.present: 'present',
  ApiV1AttendanceManualPostRequestStatusEnum.absent: 'absent',
  ApiV1AttendanceManualPostRequestStatusEnum.onLeave: 'on_leave',
  ApiV1AttendanceManualPostRequestStatusEnum.notReturned: 'not_returned',
};

const _$ApiV1AttendanceManualPostRequestMethodEnumEnumMap = {
  ApiV1AttendanceManualPostRequestMethodEnum.manual: 'manual',
  ApiV1AttendanceManualPostRequestMethodEnum.qr: 'qr',
  ApiV1AttendanceManualPostRequestMethodEnum.app: 'app',
};
