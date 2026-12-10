// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'api_v1_services_post_request.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

ApiV1ServicesPostRequest _$ApiV1ServicesPostRequestFromJson(
  Map<String, dynamic> json,
) => $checkedCreate('ApiV1ServicesPostRequest', json, ($checkedConvert) {
  $checkKeys(json, requiredKeys: const ['floorId', 'serviceType']);
  final val = ApiV1ServicesPostRequest(
    floorId: $checkedConvert('floorId', (v) => v as String),
    serviceType: $checkedConvert('serviceType', (v) => v as String),
    status: $checkedConvert(
      'status',
      (v) =>
          $enumDecodeNullable(_$ApiV1ServicesPostRequestStatusEnumEnumMap, v),
    ),
    note: $checkedConvert('note', (v) => v as String?),
  );
  return val;
});

Map<String, dynamic> _$ApiV1ServicesPostRequestToJson(
  ApiV1ServicesPostRequest instance,
) => <String, dynamic>{
  'floorId': instance.floorId,
  'serviceType': instance.serviceType,
  'status': ?_$ApiV1ServicesPostRequestStatusEnumEnumMap[instance.status],
  'note': ?instance.note,
};

const _$ApiV1ServicesPostRequestStatusEnumEnumMap = {
  ApiV1ServicesPostRequestStatusEnum.operational: 'operational',
  ApiV1ServicesPostRequestStatusEnum.degraded: 'degraded',
  ApiV1ServicesPostRequestStatusEnum.down: 'down',
};
