// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'api_v1_app_config_put_request_amenity_definitions_inner.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

ApiV1AppConfigPutRequestAmenityDefinitionsInner
_$ApiV1AppConfigPutRequestAmenityDefinitionsInnerFromJson(
  Map<String, dynamic> json,
) => $checkedCreate('ApiV1AppConfigPutRequestAmenityDefinitionsInner', json, (
  $checkedConvert,
) {
  $checkKeys(json, requiredKeys: const ['key', 'label', 'icon', 'category']);
  final val = ApiV1AppConfigPutRequestAmenityDefinitionsInner(
    key: $checkedConvert('key', (v) => v as String),
    label: $checkedConvert('label', (v) => v as String),
    icon: $checkedConvert('icon', (v) => v as String),
    category: $checkedConvert(
      'category',
      (v) => $enumDecode(
        _$ApiV1AppConfigPutRequestAmenityDefinitionsInnerCategoryEnumEnumMap,
        v,
      ),
    ),
    showAsStatusLabel: $checkedConvert(
      'showAsStatusLabel',
      (v) => v as bool? ?? false,
    ),
    isPerFloor: $checkedConvert('isPerFloor', (v) => v as bool? ?? true),
    maxPerFloor: $checkedConvert('maxPerFloor', (v) => (v as num?)?.toInt()),
    applicableComplaintCategories: $checkedConvert(
      'applicableComplaintCategories',
      (v) => (v as List<dynamic>?)?.map((e) => e as String).toList(),
    ),
  );
  return val;
});

Map<String, dynamic> _$ApiV1AppConfigPutRequestAmenityDefinitionsInnerToJson(
  ApiV1AppConfigPutRequestAmenityDefinitionsInner instance,
) => <String, dynamic>{
  'key': instance.key,
  'label': instance.label,
  'icon': instance.icon,
  'category':
      _$ApiV1AppConfigPutRequestAmenityDefinitionsInnerCategoryEnumEnumMap[instance
          .category]!,
  'showAsStatusLabel': ?instance.showAsStatusLabel,
  'isPerFloor': ?instance.isPerFloor,
  'maxPerFloor': ?instance.maxPerFloor,
  'applicableComplaintCategories': ?instance.applicableComplaintCategories,
};

const _$ApiV1AppConfigPutRequestAmenityDefinitionsInnerCategoryEnumEnumMap = {
  ApiV1AppConfigPutRequestAmenityDefinitionsInnerCategoryEnum.essential:
      'essential',
  ApiV1AppConfigPutRequestAmenityDefinitionsInnerCategoryEnum.appliance:
      'appliance',
  ApiV1AppConfigPutRequestAmenityDefinitionsInnerCategoryEnum.furnishing:
      'furnishing',
  ApiV1AppConfigPutRequestAmenityDefinitionsInnerCategoryEnum.other: 'other',
};
