// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'api_v1_services_id_put_request.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

ApiV1ServicesIdPutRequest _$ApiV1ServicesIdPutRequestFromJson(
  Map<String, dynamic> json,
) => $checkedCreate('ApiV1ServicesIdPutRequest', json, ($checkedConvert) {
  $checkKeys(json, requiredKeys: const ['status']);
  final val = ApiV1ServicesIdPutRequest(
    status: $checkedConvert(
      'status',
      (v) => $enumDecode(_$ApiV1ServicesIdPutRequestStatusEnumEnumMap, v),
    ),
    note: $checkedConvert('note', (v) => v as String?),
  );
  return val;
});

Map<String, dynamic> _$ApiV1ServicesIdPutRequestToJson(
  ApiV1ServicesIdPutRequest instance,
) => <String, dynamic>{
  'status': _$ApiV1ServicesIdPutRequestStatusEnumEnumMap[instance.status]!,
  'note': ?instance.note,
};

const _$ApiV1ServicesIdPutRequestStatusEnumEnumMap = {
  ApiV1ServicesIdPutRequestStatusEnum.operational: 'operational',
  ApiV1ServicesIdPutRequestStatusEnum.degraded: 'degraded',
  ApiV1ServicesIdPutRequestStatusEnum.down: 'down',
};
