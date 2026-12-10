// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'api_v1_rooms_post_request.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

ApiV1RoomsPostRequest _$ApiV1RoomsPostRequestFromJson(
  Map<String, dynamic> json,
) => $checkedCreate('ApiV1RoomsPostRequest', json, ($checkedConvert) {
  $checkKeys(
    json,
    requiredKeys: const ['roomNumber', 'floorId', 'sharingType', 'monthlyRent'],
  );
  final val = ApiV1RoomsPostRequest(
    roomNumber: $checkedConvert('roomNumber', (v) => v as String),
    floorId: $checkedConvert('floorId', (v) => v as String),
    sharingType: $checkedConvert('sharingType', (v) => v as num),
    monthlyRent: $checkedConvert('monthlyRent', (v) => v as num),
    description: $checkedConvert('description', (v) => v as String?),
    photos: $checkedConvert(
      'photos',
      (v) => (v as List<dynamic>?)?.map((e) => e as String).toList(),
    ),
    roomAmenities: $checkedConvert(
      'roomAmenities',
      (v) => (v as List<dynamic>?)
          ?.map(
            (e) => ApiV1RoomsPostRequestRoomAmenitiesInner.fromJson(
              e as Map<String, dynamic>,
            ),
          )
          .toList(),
    ),
  );
  return val;
});

Map<String, dynamic> _$ApiV1RoomsPostRequestToJson(
  ApiV1RoomsPostRequest instance,
) => <String, dynamic>{
  'roomNumber': instance.roomNumber,
  'floorId': instance.floorId,
  'sharingType': instance.sharingType,
  'monthlyRent': instance.monthlyRent,
  'description': ?instance.description,
  'photos': ?instance.photos,
  'roomAmenities': ?instance.roomAmenities?.map((e) => e.toJson()).toList(),
};
