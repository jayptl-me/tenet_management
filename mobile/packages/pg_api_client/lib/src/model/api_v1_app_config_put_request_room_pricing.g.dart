// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'api_v1_app_config_put_request_room_pricing.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

ApiV1AppConfigPutRequestRoomPricing
_$ApiV1AppConfigPutRequestRoomPricingFromJson(Map<String, dynamic> json) =>
    $checkedCreate('ApiV1AppConfigPutRequestRoomPricing', json, (
      $checkedConvert,
    ) {
      $checkKeys(
        json,
        requiredKeys: const ['sharing2', 'sharing3', 'sharing4'],
      );
      final val = ApiV1AppConfigPutRequestRoomPricing(
        sharing2: $checkedConvert('sharing2', (v) => v as num),
        sharing3: $checkedConvert('sharing3', (v) => v as num),
        sharing4: $checkedConvert('sharing4', (v) => v as num),
      );
      return val;
    });

Map<String, dynamic> _$ApiV1AppConfigPutRequestRoomPricingToJson(
  ApiV1AppConfigPutRequestRoomPricing instance,
) => <String, dynamic>{
  'sharing2': instance.sharing2,
  'sharing3': instance.sharing3,
  'sharing4': instance.sharing4,
};
