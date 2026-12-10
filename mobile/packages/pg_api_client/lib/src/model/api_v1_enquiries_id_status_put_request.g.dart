// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'api_v1_enquiries_id_status_put_request.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

ApiV1EnquiriesIdStatusPutRequest _$ApiV1EnquiriesIdStatusPutRequestFromJson(
  Map<String, dynamic> json,
) => $checkedCreate('ApiV1EnquiriesIdStatusPutRequest', json, (
  $checkedConvert,
) {
  $checkKeys(json, requiredKeys: const ['status']);
  final val = ApiV1EnquiriesIdStatusPutRequest(
    status: $checkedConvert(
      'status',
      (v) =>
          $enumDecode(_$ApiV1EnquiriesIdStatusPutRequestStatusEnumEnumMap, v),
    ),
    notes: $checkedConvert('notes', (v) => v as String?),
  );
  return val;
});

Map<String, dynamic> _$ApiV1EnquiriesIdStatusPutRequestToJson(
  ApiV1EnquiriesIdStatusPutRequest instance,
) => <String, dynamic>{
  'status':
      _$ApiV1EnquiriesIdStatusPutRequestStatusEnumEnumMap[instance.status]!,
  'notes': ?instance.notes,
};

const _$ApiV1EnquiriesIdStatusPutRequestStatusEnumEnumMap = {
  ApiV1EnquiriesIdStatusPutRequestStatusEnum.new_: 'new',
  ApiV1EnquiriesIdStatusPutRequestStatusEnum.contacted: 'contacted',
  ApiV1EnquiriesIdStatusPutRequestStatusEnum.converted: 'converted',
  ApiV1EnquiriesIdStatusPutRequestStatusEnum.lost: 'lost',
};
