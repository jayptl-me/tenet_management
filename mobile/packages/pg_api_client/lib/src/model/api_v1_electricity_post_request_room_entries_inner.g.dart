// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'api_v1_electricity_post_request_room_entries_inner.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

ApiV1ElectricityPostRequestRoomEntriesInner
_$ApiV1ElectricityPostRequestRoomEntriesInnerFromJson(
  Map<String, dynamic> json,
) => $checkedCreate('ApiV1ElectricityPostRequestRoomEntriesInner', json, (
  $checkedConvert,
) {
  $checkKeys(
    json,
    requiredKeys: const [
      'roomId',
      'previousReading',
      'currentReading',
      'ratePerUnit',
    ],
  );
  final val = ApiV1ElectricityPostRequestRoomEntriesInner(
    roomId: $checkedConvert('roomId', (v) => v as String),
    previousReading: $checkedConvert('previousReading', (v) => v as num),
    currentReading: $checkedConvert('currentReading', (v) => v as num),
    ratePerUnit: $checkedConvert('ratePerUnit', (v) => v as num),
  );
  return val;
});

Map<String, dynamic> _$ApiV1ElectricityPostRequestRoomEntriesInnerToJson(
  ApiV1ElectricityPostRequestRoomEntriesInner instance,
) => <String, dynamic>{
  'roomId': instance.roomId,
  'previousReading': instance.previousReading,
  'currentReading': instance.currentReading,
  'ratePerUnit': instance.ratePerUnit,
};
