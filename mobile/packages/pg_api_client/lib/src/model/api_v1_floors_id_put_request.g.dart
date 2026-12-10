// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'api_v1_floors_id_put_request.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

ApiV1FloorsIdPutRequest _$ApiV1FloorsIdPutRequestFromJson(
  Map<String, dynamic> json,
) => $checkedCreate('ApiV1FloorsIdPutRequest', json, ($checkedConvert) {
  final val = ApiV1FloorsIdPutRequest(
    floorNumber: $checkedConvert('floorNumber', (v) => (v as num?)?.toInt()),
    label: $checkedConvert('label', (v) => v as String?),
    totalRooms: $checkedConvert('totalRooms', (v) => (v as num?)?.toInt()),
    amenityCounts: $checkedConvert(
      'amenityCounts',
      (v) => (v as List<dynamic>?)
          ?.map(
            (e) => ApiV1FloorsPostRequestAmenityCountsInner.fromJson(
              e as Map<String, dynamic>,
            ),
          )
          .toList(),
    ),
    amenities: $checkedConvert(
      'amenities',
      (v) => v == null
          ? null
          : ApiV1FloorsPostRequestAmenities.fromJson(v as Map<String, dynamic>),
    ),
  );
  return val;
});

Map<String, dynamic> _$ApiV1FloorsIdPutRequestToJson(
  ApiV1FloorsIdPutRequest instance,
) => <String, dynamic>{
  'floorNumber': ?instance.floorNumber,
  'label': ?instance.label,
  'totalRooms': ?instance.totalRooms,
  'amenityCounts': ?instance.amenityCounts?.map((e) => e.toJson()).toList(),
  'amenities': ?instance.amenities?.toJson(),
};
