// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'api_v1_menus_post_request_meals_breakfast_inner.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

ApiV1MenusPostRequestMealsBreakfastInner
_$ApiV1MenusPostRequestMealsBreakfastInnerFromJson(Map<String, dynamic> json) =>
    $checkedCreate('ApiV1MenusPostRequestMealsBreakfastInner', json, (
      $checkedConvert,
    ) {
      $checkKeys(json, requiredKeys: const ['name']);
      final val = ApiV1MenusPostRequestMealsBreakfastInner(
        name: $checkedConvert('name', (v) => v as String),
        description: $checkedConvert('description', (v) => v as String?),
        category: $checkedConvert('category', (v) => v as String?),
      );
      return val;
    });

Map<String, dynamic> _$ApiV1MenusPostRequestMealsBreakfastInnerToJson(
  ApiV1MenusPostRequestMealsBreakfastInner instance,
) => <String, dynamic>{
  'name': instance.name,
  'description': ?instance.description,
  'category': ?instance.category,
};
