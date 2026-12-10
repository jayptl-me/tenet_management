// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'api_v1_services_id_full_put_request.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

ApiV1ServicesIdFullPutRequest _$ApiV1ServicesIdFullPutRequestFromJson(
  Map<String, dynamic> json,
) => $checkedCreate('ApiV1ServicesIdFullPutRequest', json, ($checkedConvert) {
  final val = ApiV1ServicesIdFullPutRequest(
    serviceType: $checkedConvert('serviceType', (v) => v as String?),
    status: $checkedConvert(
      'status',
      (v) => $enumDecodeNullable(
        _$ApiV1ServicesIdFullPutRequestStatusEnumEnumMap,
        v,
      ),
    ),
    note: $checkedConvert('note', (v) => v as String?),
  );
  return val;
});

Map<String, dynamic> _$ApiV1ServicesIdFullPutRequestToJson(
  ApiV1ServicesIdFullPutRequest instance,
) => <String, dynamic>{
  'serviceType': ?instance.serviceType,
  'status': ?_$ApiV1ServicesIdFullPutRequestStatusEnumEnumMap[instance.status],
  'note': ?instance.note,
};

const _$ApiV1ServicesIdFullPutRequestStatusEnumEnumMap = {
  ApiV1ServicesIdFullPutRequestStatusEnum.operational: 'operational',
  ApiV1ServicesIdFullPutRequestStatusEnum.degraded: 'degraded',
  ApiV1ServicesIdFullPutRequestStatusEnum.down: 'down',
};
