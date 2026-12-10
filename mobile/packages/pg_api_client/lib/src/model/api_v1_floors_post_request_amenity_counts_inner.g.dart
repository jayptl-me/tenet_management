// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'api_v1_floors_post_request_amenity_counts_inner.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

ApiV1FloorsPostRequestAmenityCountsInner
_$ApiV1FloorsPostRequestAmenityCountsInnerFromJson(Map<String, dynamic> json) =>
    $checkedCreate('ApiV1FloorsPostRequestAmenityCountsInner', json, (
      $checkedConvert,
    ) {
      $checkKeys(json, requiredKeys: const ['amenityKey', 'count']);
      final val = ApiV1FloorsPostRequestAmenityCountsInner(
        amenityKey: $checkedConvert('amenityKey', (v) => v as String),
        count: $checkedConvert('count', (v) => (v as num).toInt()),
      );
      return val;
    });

Map<String, dynamic> _$ApiV1FloorsPostRequestAmenityCountsInnerToJson(
  ApiV1FloorsPostRequestAmenityCountsInner instance,
) => <String, dynamic>{
  'amenityKey': instance.amenityKey,
  'count': instance.count,
};
