// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'api_v1_complaints_id_status_put_request.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

ApiV1ComplaintsIdStatusPutRequest _$ApiV1ComplaintsIdStatusPutRequestFromJson(
  Map<String, dynamic> json,
) => $checkedCreate('ApiV1ComplaintsIdStatusPutRequest', json, (
  $checkedConvert,
) {
  $checkKeys(json, requiredKeys: const ['status']);
  final val = ApiV1ComplaintsIdStatusPutRequest(
    status: $checkedConvert(
      'status',
      (v) =>
          $enumDecode(_$ApiV1ComplaintsIdStatusPutRequestStatusEnumEnumMap, v),
    ),
    adminNotes: $checkedConvert('adminNotes', (v) => v as String?),
  );
  return val;
});

Map<String, dynamic> _$ApiV1ComplaintsIdStatusPutRequestToJson(
  ApiV1ComplaintsIdStatusPutRequest instance,
) => <String, dynamic>{
  'status':
      _$ApiV1ComplaintsIdStatusPutRequestStatusEnumEnumMap[instance.status]!,
  'adminNotes': ?instance.adminNotes,
};

const _$ApiV1ComplaintsIdStatusPutRequestStatusEnumEnumMap = {
  ApiV1ComplaintsIdStatusPutRequestStatusEnum.open: 'open',
  ApiV1ComplaintsIdStatusPutRequestStatusEnum.inProgress: 'in_progress',
  ApiV1ComplaintsIdStatusPutRequestStatusEnum.resolved: 'resolved',
  ApiV1ComplaintsIdStatusPutRequestStatusEnum.dismissed: 'dismissed',
};
