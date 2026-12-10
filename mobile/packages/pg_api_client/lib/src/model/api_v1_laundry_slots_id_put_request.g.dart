// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'api_v1_laundry_slots_id_put_request.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

ApiV1LaundrySlotsIdPutRequest _$ApiV1LaundrySlotsIdPutRequestFromJson(
  Map<String, dynamic> json,
) => $checkedCreate('ApiV1LaundrySlotsIdPutRequest', json, ($checkedConvert) {
  final val = ApiV1LaundrySlotsIdPutRequest(
    status: $checkedConvert(
      'status',
      (v) => $enumDecodeNullable(
        _$ApiV1LaundrySlotsIdPutRequestStatusEnumEnumMap,
        v,
      ),
    ),
    slotDate: $checkedConvert('slotDate', (v) => v as String?),
    slotTime: $checkedConvert('slotTime', (v) => v as String?),
    items: $checkedConvert('items', (v) => (v as num?)?.toInt()),
    notes: $checkedConvert('notes', (v) => v as String?),
  );
  return val;
});

Map<String, dynamic> _$ApiV1LaundrySlotsIdPutRequestToJson(
  ApiV1LaundrySlotsIdPutRequest instance,
) => <String, dynamic>{
  'status': ?_$ApiV1LaundrySlotsIdPutRequestStatusEnumEnumMap[instance.status],
  'slotDate': ?instance.slotDate,
  'slotTime': ?instance.slotTime,
  'items': ?instance.items,
  'notes': ?instance.notes,
};

const _$ApiV1LaundrySlotsIdPutRequestStatusEnumEnumMap = {
  ApiV1LaundrySlotsIdPutRequestStatusEnum.booked: 'booked',
  ApiV1LaundrySlotsIdPutRequestStatusEnum.confirmed: 'confirmed',
  ApiV1LaundrySlotsIdPutRequestStatusEnum.completed: 'completed',
  ApiV1LaundrySlotsIdPutRequestStatusEnum.cancelled: 'cancelled',
};
