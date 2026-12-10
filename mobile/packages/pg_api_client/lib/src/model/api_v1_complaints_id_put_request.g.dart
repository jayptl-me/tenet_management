// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'api_v1_complaints_id_put_request.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

ApiV1ComplaintsIdPutRequest _$ApiV1ComplaintsIdPutRequestFromJson(
  Map<String, dynamic> json,
) => $checkedCreate('ApiV1ComplaintsIdPutRequest', json, ($checkedConvert) {
  final val = ApiV1ComplaintsIdPutRequest(
    title: $checkedConvert('title', (v) => v as String?),
    description: $checkedConvert('description', (v) => v as String?),
    category: $checkedConvert('category', (v) => v as String?),
    priority: $checkedConvert(
      'priority',
      (v) => $enumDecodeNullable(
        _$ApiV1ComplaintsIdPutRequestPriorityEnumEnumMap,
        v,
      ),
    ),
    status: $checkedConvert(
      'status',
      (v) => $enumDecodeNullable(
        _$ApiV1ComplaintsIdPutRequestStatusEnumEnumMap,
        v,
      ),
    ),
    adminNotes: $checkedConvert('adminNotes', (v) => v as String?),
    photos: $checkedConvert(
      'photos',
      (v) => (v as List<dynamic>?)?.map((e) => e as String).toList(),
    ),
  );
  return val;
});

Map<String, dynamic> _$ApiV1ComplaintsIdPutRequestToJson(
  ApiV1ComplaintsIdPutRequest instance,
) => <String, dynamic>{
  'title': ?instance.title,
  'description': ?instance.description,
  'category': ?instance.category,
  'priority':
      ?_$ApiV1ComplaintsIdPutRequestPriorityEnumEnumMap[instance.priority],
  'status': ?_$ApiV1ComplaintsIdPutRequestStatusEnumEnumMap[instance.status],
  'adminNotes': ?instance.adminNotes,
  'photos': ?instance.photos,
};

const _$ApiV1ComplaintsIdPutRequestPriorityEnumEnumMap = {
  ApiV1ComplaintsIdPutRequestPriorityEnum.low: 'low',
  ApiV1ComplaintsIdPutRequestPriorityEnum.medium: 'medium',
  ApiV1ComplaintsIdPutRequestPriorityEnum.high: 'high',
  ApiV1ComplaintsIdPutRequestPriorityEnum.urgent: 'urgent',
};

const _$ApiV1ComplaintsIdPutRequestStatusEnumEnumMap = {
  ApiV1ComplaintsIdPutRequestStatusEnum.open: 'open',
  ApiV1ComplaintsIdPutRequestStatusEnum.inProgress: 'in_progress',
  ApiV1ComplaintsIdPutRequestStatusEnum.resolved: 'resolved',
  ApiV1ComplaintsIdPutRequestStatusEnum.dismissed: 'dismissed',
};
