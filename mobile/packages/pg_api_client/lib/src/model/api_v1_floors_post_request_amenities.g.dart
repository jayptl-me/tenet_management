// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'api_v1_floors_post_request_amenities.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

ApiV1FloorsPostRequestAmenities _$ApiV1FloorsPostRequestAmenitiesFromJson(
  Map<String, dynamic> json,
) => $checkedCreate('ApiV1FloorsPostRequestAmenities', json, ($checkedConvert) {
  final val = ApiV1FloorsPostRequestAmenities(
    washingMachines: $checkedConvert(
      'washingMachines',
      (v) => (v as num?)?.toInt(),
    ),
    fridges: $checkedConvert('fridges', (v) => (v as num?)?.toInt()),
  );
  return val;
});

Map<String, dynamic> _$ApiV1FloorsPostRequestAmenitiesToJson(
  ApiV1FloorsPostRequestAmenities instance,
) => <String, dynamic>{
  'washingMachines': ?instance.washingMachines,
  'fridges': ?instance.fridges,
};
