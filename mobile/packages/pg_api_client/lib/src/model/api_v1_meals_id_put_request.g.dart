// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'api_v1_meals_id_put_request.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

ApiV1MealsIdPutRequest _$ApiV1MealsIdPutRequestFromJson(
  Map<String, dynamic> json,
) => $checkedCreate('ApiV1MealsIdPutRequest', json, ($checkedConvert) {
  final val = ApiV1MealsIdPutRequest(
    mealType: $checkedConvert(
      'mealType',
      (v) =>
          $enumDecodeNullable(_$ApiV1MealsIdPutRequestMealTypeEnumEnumMap, v),
    ),
    rating: $checkedConvert('rating', (v) => (v as num?)?.toInt()),
    comment: $checkedConvert('comment', (v) => v as String?),
    status: $checkedConvert(
      'status',
      (v) => $enumDecodeNullable(_$ApiV1MealsIdPutRequestStatusEnumEnumMap, v),
    ),
    categories: $checkedConvert(
      'categories',
      (v) => (v as List<dynamic>?)?.map((e) => e as String).toList(),
    ),
  );
  return val;
});

Map<String, dynamic> _$ApiV1MealsIdPutRequestToJson(
  ApiV1MealsIdPutRequest instance,
) => <String, dynamic>{
  'mealType': ?_$ApiV1MealsIdPutRequestMealTypeEnumEnumMap[instance.mealType],
  'rating': ?instance.rating,
  'comment': ?instance.comment,
  'status': ?_$ApiV1MealsIdPutRequestStatusEnumEnumMap[instance.status],
  'categories': ?instance.categories,
};

const _$ApiV1MealsIdPutRequestMealTypeEnumEnumMap = {
  ApiV1MealsIdPutRequestMealTypeEnum.breakfast: 'breakfast',
  ApiV1MealsIdPutRequestMealTypeEnum.lunch: 'lunch',
  ApiV1MealsIdPutRequestMealTypeEnum.dinner: 'dinner',
};

const _$ApiV1MealsIdPutRequestStatusEnumEnumMap = {
  ApiV1MealsIdPutRequestStatusEnum.submitted: 'submitted',
  ApiV1MealsIdPutRequestStatusEnum.acknowledged: 'acknowledged',
  ApiV1MealsIdPutRequestStatusEnum.actioned: 'actioned',
};
