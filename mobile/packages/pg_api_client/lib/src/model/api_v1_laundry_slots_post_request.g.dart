// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'api_v1_laundry_slots_post_request.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

ApiV1LaundrySlotsPostRequest _$ApiV1LaundrySlotsPostRequestFromJson(
  Map<String, dynamic> json,
) => $checkedCreate('ApiV1LaundrySlotsPostRequest', json, ($checkedConvert) {
  $checkKeys(json, requiredKeys: const ['tenantId', 'slotDate', 'slotTime']);
  final val = ApiV1LaundrySlotsPostRequest(
    tenantId: $checkedConvert('tenantId', (v) => v as String),
    slotDate: $checkedConvert('slotDate', (v) => v as String),
    slotTime: $checkedConvert('slotTime', (v) => v as String),
    items: $checkedConvert('items', (v) => (v as num?)?.toInt()),
    notes: $checkedConvert('notes', (v) => v as String?),
  );
  return val;
});

Map<String, dynamic> _$ApiV1LaundrySlotsPostRequestToJson(
  ApiV1LaundrySlotsPostRequest instance,
) => <String, dynamic>{
  'tenantId': instance.tenantId,
  'slotDate': instance.slotDate,
  'slotTime': instance.slotTime,
  'items': ?instance.items,
  'notes': ?instance.notes,
};
