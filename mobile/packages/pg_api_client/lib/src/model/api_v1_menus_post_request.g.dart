// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'api_v1_menus_post_request.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

ApiV1MenusPostRequest _$ApiV1MenusPostRequestFromJson(
  Map<String, dynamic> json,
) => $checkedCreate('ApiV1MenusPostRequest', json, ($checkedConvert) {
  $checkKeys(json, requiredKeys: const ['date', 'meals']);
  final val = ApiV1MenusPostRequest(
    date: $checkedConvert('date', (v) => v as String),
    meals: $checkedConvert(
      'meals',
      (v) => ApiV1MenusPostRequestMeals.fromJson(v as Map<String, dynamic>),
    ),
  );
  return val;
});

Map<String, dynamic> _$ApiV1MenusPostRequestToJson(
  ApiV1MenusPostRequest instance,
) => <String, dynamic>{'date': instance.date, 'meals': instance.meals.toJson()};
