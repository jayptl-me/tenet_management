// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'api_v1_washing_machines_id_claim_post_request.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

ApiV1WashingMachinesIdClaimPostRequest
_$ApiV1WashingMachinesIdClaimPostRequestFromJson(Map<String, dynamic> json) =>
    $checkedCreate('ApiV1WashingMachinesIdClaimPostRequest', json, (
      $checkedConvert,
    ) {
      final val = ApiV1WashingMachinesIdClaimPostRequest(
        timerDuration: $checkedConvert(
          'timerDuration',
          (v) => (v as num?)?.toInt(),
        ),
      );
      return val;
    });

Map<String, dynamic> _$ApiV1WashingMachinesIdClaimPostRequestToJson(
  ApiV1WashingMachinesIdClaimPostRequest instance,
) => <String, dynamic>{'timerDuration': ?instance.timerDuration};
