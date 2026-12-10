// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'api_v1_meals_feedback_post_request.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

ApiV1MealsFeedbackPostRequest _$ApiV1MealsFeedbackPostRequestFromJson(
  Map<String, dynamic> json,
) => $checkedCreate('ApiV1MealsFeedbackPostRequest', json, ($checkedConvert) {
  $checkKeys(
    json,
    requiredKeys: const ['date', 'mealType', 'rating', 'categories'],
  );
  final val = ApiV1MealsFeedbackPostRequest(
    date: $checkedConvert('date', (v) => v as String),
    mealType: $checkedConvert(
      'mealType',
      (v) => $enumDecode(_$ApiV1MealsFeedbackPostRequestMealTypeEnumEnumMap, v),
    ),
    rating: $checkedConvert('rating', (v) => (v as num).toInt()),
    categories: $checkedConvert(
      'categories',
      (v) => (v as List<dynamic>).map((e) => e as String).toList(),
    ),
    comment: $checkedConvert('comment', (v) => v as String?),
  );
  return val;
});

Map<String, dynamic> _$ApiV1MealsFeedbackPostRequestToJson(
  ApiV1MealsFeedbackPostRequest instance,
) => <String, dynamic>{
  'date': instance.date,
  'mealType':
      _$ApiV1MealsFeedbackPostRequestMealTypeEnumEnumMap[instance.mealType]!,
  'rating': instance.rating,
  'categories': instance.categories,
  'comment': ?instance.comment,
};

const _$ApiV1MealsFeedbackPostRequestMealTypeEnumEnumMap = {
  ApiV1MealsFeedbackPostRequestMealTypeEnum.breakfast: 'breakfast',
  ApiV1MealsFeedbackPostRequestMealTypeEnum.lunch: 'lunch',
  ApiV1MealsFeedbackPostRequestMealTypeEnum.dinner: 'dinner',
};
