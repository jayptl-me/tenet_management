// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'api_v1_menus_post_request_meals.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

ApiV1MenusPostRequestMeals _$ApiV1MenusPostRequestMealsFromJson(
  Map<String, dynamic> json,
) => $checkedCreate('ApiV1MenusPostRequestMeals', json, ($checkedConvert) {
  final val = ApiV1MenusPostRequestMeals(
    breakfast: $checkedConvert(
      'breakfast',
      (v) => (v as List<dynamic>?)
          ?.map(
            (e) => ApiV1MenusPostRequestMealsBreakfastInner.fromJson(
              e as Map<String, dynamic>,
            ),
          )
          .toList(),
    ),
    lunch: $checkedConvert(
      'lunch',
      (v) => (v as List<dynamic>?)
          ?.map(
            (e) => ApiV1MenusPostRequestMealsBreakfastInner.fromJson(
              e as Map<String, dynamic>,
            ),
          )
          .toList(),
    ),
    dinner: $checkedConvert(
      'dinner',
      (v) => (v as List<dynamic>?)
          ?.map(
            (e) => ApiV1MenusPostRequestMealsBreakfastInner.fromJson(
              e as Map<String, dynamic>,
            ),
          )
          .toList(),
    ),
    snacks: $checkedConvert(
      'snacks',
      (v) => (v as List<dynamic>?)
          ?.map(
            (e) => ApiV1MenusPostRequestMealsBreakfastInner.fromJson(
              e as Map<String, dynamic>,
            ),
          )
          .toList(),
    ),
  );
  return val;
});

Map<String, dynamic> _$ApiV1MenusPostRequestMealsToJson(
  ApiV1MenusPostRequestMeals instance,
) => <String, dynamic>{
  'breakfast': ?instance.breakfast?.map((e) => e.toJson()).toList(),
  'lunch': ?instance.lunch?.map((e) => e.toJson()).toList(),
  'dinner': ?instance.dinner?.map((e) => e.toJson()).toList(),
  'snacks': ?instance.snacks?.map((e) => e.toJson()).toList(),
};
