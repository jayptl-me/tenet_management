// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'api_v1_leaves_post_request.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

ApiV1LeavesPostRequest _$ApiV1LeavesPostRequestFromJson(
  Map<String, dynamic> json,
) => $checkedCreate('ApiV1LeavesPostRequest', json, ($checkedConvert) {
  $checkKeys(
    json,
    requiredKeys: const ['tenantId', 'fromDate', 'toDate', 'reason'],
  );
  final val = ApiV1LeavesPostRequest(
    tenantId: $checkedConvert('tenantId', (v) => v as String),
    fromDate: $checkedConvert('fromDate', (v) => v as String),
    toDate: $checkedConvert('toDate', (v) => v as String),
    reason: $checkedConvert('reason', (v) => v as String),
  );
  return val;
});

Map<String, dynamic> _$ApiV1LeavesPostRequestToJson(
  ApiV1LeavesPostRequest instance,
) => <String, dynamic>{
  'tenantId': instance.tenantId,
  'fromDate': instance.fromDate,
  'toDate': instance.toDate,
  'reason': instance.reason,
};
