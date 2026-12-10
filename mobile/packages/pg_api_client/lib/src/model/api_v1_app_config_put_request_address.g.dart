// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'api_v1_app_config_put_request_address.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

ApiV1AppConfigPutRequestAddress _$ApiV1AppConfigPutRequestAddressFromJson(
  Map<String, dynamic> json,
) => $checkedCreate('ApiV1AppConfigPutRequestAddress', json, ($checkedConvert) {
  $checkKeys(json, requiredKeys: const ['line1', 'city', 'state', 'pincode']);
  final val = ApiV1AppConfigPutRequestAddress(
    line1: $checkedConvert('line1', (v) => v as String),
    line2: $checkedConvert('line2', (v) => v as String?),
    city: $checkedConvert('city', (v) => v as String),
    state: $checkedConvert('state', (v) => v as String),
    pincode: $checkedConvert('pincode', (v) => v as String),
  );
  return val;
});

Map<String, dynamic> _$ApiV1AppConfigPutRequestAddressToJson(
  ApiV1AppConfigPutRequestAddress instance,
) => <String, dynamic>{
  'line1': instance.line1,
  'line2': ?instance.line2,
  'city': instance.city,
  'state': instance.state,
  'pincode': instance.pincode,
};
