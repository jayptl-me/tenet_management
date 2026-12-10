// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'api_v1_app_config_put_request_testimonials_inner.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

ApiV1AppConfigPutRequestTestimonialsInner
_$ApiV1AppConfigPutRequestTestimonialsInnerFromJson(
  Map<String, dynamic> json,
) => $checkedCreate('ApiV1AppConfigPutRequestTestimonialsInner', json, (
  $checkedConvert,
) {
  $checkKeys(json, requiredKeys: const ['name', 'rating', 'quote']);
  final val = ApiV1AppConfigPutRequestTestimonialsInner(
    name: $checkedConvert('name', (v) => v as String),
    occupation: $checkedConvert('occupation', (v) => v as String?),
    rating: $checkedConvert('rating', (v) => v as num),
    quote: $checkedConvert('quote', (v) => v as String),
  );
  return val;
});

Map<String, dynamic> _$ApiV1AppConfigPutRequestTestimonialsInnerToJson(
  ApiV1AppConfigPutRequestTestimonialsInner instance,
) => <String, dynamic>{
  'name': instance.name,
  'occupation': ?instance.occupation,
  'rating': instance.rating,
  'quote': instance.quote,
};
