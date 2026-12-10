// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'api_v1_meals_post_request.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

ApiV1MealsPostRequest _$ApiV1MealsPostRequestFromJson(
  Map<String, dynamic> json,
) => $checkedCreate('ApiV1MealsPostRequest', json, ($checkedConvert) {
  $checkKeys(
    json,
    requiredKeys: const ['tenantId', 'date', 'mealType', 'rating'],
  );
  final val = ApiV1MealsPostRequest(
    tenantId: $checkedConvert('tenantId', (v) => v as String),
    date: $checkedConvert('date', (v) => v as String),
    mealType: $checkedConvert(
      'mealType',
      (v) => $enumDecode(_$ApiV1MealsPostRequestMealTypeEnumEnumMap, v),
    ),
    rating: $checkedConvert('rating', (v) => (v as num).toInt()),
    categories: $checkedConvert(
      'categories',
      (v) => (v as List<dynamic>?)?.map((e) => e as String).toList(),
    ),
    comment: $checkedConvert('comment', (v) => v as String?),
  );
  return val;
});

Map<String, dynamic> _$ApiV1MealsPostRequestToJson(
  ApiV1MealsPostRequest instance,
) => <String, dynamic>{
  'tenantId': instance.tenantId,
  'date': instance.date,
  'mealType': _$ApiV1MealsPostRequestMealTypeEnumEnumMap[instance.mealType]!,
  'rating': instance.rating,
  'categories': ?instance.categories,
  'comment': ?instance.comment,
};

const _$ApiV1MealsPostRequestMealTypeEnumEnumMap = {
  ApiV1MealsPostRequestMealTypeEnum.breakfast: 'breakfast',
  ApiV1MealsPostRequestMealTypeEnum.lunch: 'lunch',
  ApiV1MealsPostRequestMealTypeEnum.dinner: 'dinner',
};
