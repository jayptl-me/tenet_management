// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'api_v1_attendance_id_put_request.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

ApiV1AttendanceIdPutRequest _$ApiV1AttendanceIdPutRequestFromJson(
  Map<String, dynamic> json,
) => $checkedCreate('ApiV1AttendanceIdPutRequest', json, ($checkedConvert) {
  final val = ApiV1AttendanceIdPutRequest(
    date: $checkedConvert('date', (v) => v as String?),
    status: $checkedConvert(
      'status',
      (v) => $enumDecodeNullable(
        _$ApiV1AttendanceIdPutRequestStatusEnumEnumMap,
        v,
      ),
    ),
    checkInTime: $checkedConvert('checkInTime', (v) => v as String?),
    checkOutTime: $checkedConvert('checkOutTime', (v) => v as String?),
    checkIn: $checkedConvert('checkIn', (v) => v as String?),
    checkOut: $checkedConvert('checkOut', (v) => v as String?),
    notes: $checkedConvert('notes', (v) => v as String?),
  );
  return val;
});

Map<String, dynamic> _$ApiV1AttendanceIdPutRequestToJson(
  ApiV1AttendanceIdPutRequest instance,
) => <String, dynamic>{
  'date': ?instance.date,
  'status': ?_$ApiV1AttendanceIdPutRequestStatusEnumEnumMap[instance.status],
  'checkInTime': ?instance.checkInTime,
  'checkOutTime': ?instance.checkOutTime,
  'checkIn': ?instance.checkIn,
  'checkOut': ?instance.checkOut,
  'notes': ?instance.notes,
};

const _$ApiV1AttendanceIdPutRequestStatusEnumEnumMap = {
  ApiV1AttendanceIdPutRequestStatusEnum.present: 'present',
  ApiV1AttendanceIdPutRequestStatusEnum.absent: 'absent',
  ApiV1AttendanceIdPutRequestStatusEnum.onLeave: 'on_leave',
  ApiV1AttendanceIdPutRequestStatusEnum.notReturned: 'not_returned',
};
