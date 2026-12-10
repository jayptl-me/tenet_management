// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'api_v1_notices_id_put_request.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

ApiV1NoticesIdPutRequest _$ApiV1NoticesIdPutRequestFromJson(
  Map<String, dynamic> json,
) => $checkedCreate('ApiV1NoticesIdPutRequest', json, ($checkedConvert) {
  final val = ApiV1NoticesIdPutRequest(
    title: $checkedConvert('title', (v) => v as String?),
    content: $checkedConvert('content', (v) => v as String?),
    pinned: $checkedConvert('pinned', (v) => v as bool?),
    targetType: $checkedConvert(
      'targetType',
      (v) => $enumDecodeNullable(
        _$ApiV1NoticesIdPutRequestTargetTypeEnumEnumMap,
        v,
      ),
    ),
    targetIds: $checkedConvert(
      'targetIds',
      (v) => (v as List<dynamic>?)?.map((e) => e as String).toList(),
    ),
  );
  return val;
});

Map<String, dynamic> _$ApiV1NoticesIdPutRequestToJson(
  ApiV1NoticesIdPutRequest instance,
) => <String, dynamic>{
  'title': ?instance.title,
  'content': ?instance.content,
  'pinned': ?instance.pinned,
  'targetType':
      ?_$ApiV1NoticesIdPutRequestTargetTypeEnumEnumMap[instance.targetType],
  'targetIds': ?instance.targetIds,
};

const _$ApiV1NoticesIdPutRequestTargetTypeEnumEnumMap = {
  ApiV1NoticesIdPutRequestTargetTypeEnum.all: 'all',
  ApiV1NoticesIdPutRequestTargetTypeEnum.floor: 'floor',
  ApiV1NoticesIdPutRequestTargetTypeEnum.room: 'room',
  ApiV1NoticesIdPutRequestTargetTypeEnum.individual: 'individual',
};
