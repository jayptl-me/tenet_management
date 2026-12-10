// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'api_v1_complaints_post_request.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

ApiV1ComplaintsPostRequest _$ApiV1ComplaintsPostRequestFromJson(
  Map<String, dynamic> json,
) => $checkedCreate('ApiV1ComplaintsPostRequest', json, ($checkedConvert) {
  $checkKeys(
    json,
    requiredKeys: const [
      'roomId',
      'category',
      'title',
      'description',
      'priority',
    ],
  );
  final val = ApiV1ComplaintsPostRequest(
    tenantId: $checkedConvert('tenantId', (v) => v as String?),
    roomId: $checkedConvert('roomId', (v) => v as String),
    category: $checkedConvert('category', (v) => v as String),
    title: $checkedConvert('title', (v) => v as String),
    description: $checkedConvert('description', (v) => v as String),
    priority: $checkedConvert(
      'priority',
      (v) => $enumDecode(_$ApiV1ComplaintsPostRequestPriorityEnumEnumMap, v),
    ),
    photos: $checkedConvert(
      'photos',
      (v) => (v as List<dynamic>?)?.map((e) => e as String).toList(),
    ),
  );
  return val;
});

Map<String, dynamic> _$ApiV1ComplaintsPostRequestToJson(
  ApiV1ComplaintsPostRequest instance,
) => <String, dynamic>{
  'tenantId': ?instance.tenantId,
  'roomId': instance.roomId,
  'category': instance.category,
  'title': instance.title,
  'description': instance.description,
  'priority':
      _$ApiV1ComplaintsPostRequestPriorityEnumEnumMap[instance.priority]!,
  'photos': ?instance.photos,
};

const _$ApiV1ComplaintsPostRequestPriorityEnumEnumMap = {
  ApiV1ComplaintsPostRequestPriorityEnum.low: 'low',
  ApiV1ComplaintsPostRequestPriorityEnum.medium: 'medium',
  ApiV1ComplaintsPostRequestPriorityEnum.high: 'high',
  ApiV1ComplaintsPostRequestPriorityEnum.urgent: 'urgent',
};
