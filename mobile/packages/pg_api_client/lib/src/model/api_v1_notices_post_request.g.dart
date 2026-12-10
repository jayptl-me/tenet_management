// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'api_v1_notices_post_request.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

ApiV1NoticesPostRequest _$ApiV1NoticesPostRequestFromJson(
  Map<String, dynamic> json,
) => $checkedCreate('ApiV1NoticesPostRequest', json, ($checkedConvert) {
  $checkKeys(json, requiredKeys: const ['title', 'content', 'targetType']);
  final val = ApiV1NoticesPostRequest(
    title: $checkedConvert('title', (v) => v as String),
    content: $checkedConvert('content', (v) => v as String),
    pinned: $checkedConvert('pinned', (v) => v as bool? ?? false),
    targetType: $checkedConvert(
      'targetType',
      (v) => $enumDecode(_$ApiV1NoticesPostRequestTargetTypeEnumEnumMap, v),
    ),
    targetIds: $checkedConvert(
      'targetIds',
      (v) => (v as List<dynamic>?)?.map((e) => e as String).toList(),
    ),
  );
  return val;
});

Map<String, dynamic> _$ApiV1NoticesPostRequestToJson(
  ApiV1NoticesPostRequest instance,
) => <String, dynamic>{
  'title': instance.title,
  'content': instance.content,
  'pinned': ?instance.pinned,
  'targetType':
      _$ApiV1NoticesPostRequestTargetTypeEnumEnumMap[instance.targetType]!,
  'targetIds': ?instance.targetIds,
};

const _$ApiV1NoticesPostRequestTargetTypeEnumEnumMap = {
  ApiV1NoticesPostRequestTargetTypeEnum.all: 'all',
  ApiV1NoticesPostRequestTargetTypeEnum.floor: 'floor',
  ApiV1NoticesPostRequestTargetTypeEnum.room: 'room',
  ApiV1NoticesPostRequestTargetTypeEnum.individual: 'individual',
};
