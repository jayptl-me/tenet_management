// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'api_v1_rooms_id_put_request.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

ApiV1RoomsIdPutRequest _$ApiV1RoomsIdPutRequestFromJson(
  Map<String, dynamic> json,
) => $checkedCreate('ApiV1RoomsIdPutRequest', json, ($checkedConvert) {
  final val = ApiV1RoomsIdPutRequest(
    roomNumber: $checkedConvert('roomNumber', (v) => v as String?),
    floorId: $checkedConvert('floorId', (v) => v as String?),
    sharingType: $checkedConvert('sharingType', (v) => v as num?),
    monthlyRent: $checkedConvert('monthlyRent', (v) => v as num?),
    description: $checkedConvert('description', (v) => v as String?),
    photos: $checkedConvert(
      'photos',
      (v) => (v as List<dynamic>?)?.map((e) => e as String).toList(),
    ),
    isActive: $checkedConvert('isActive', (v) => v as bool?),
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

Map<String, dynamic> _$ApiV1RoomsIdPutRequestToJson(
  ApiV1RoomsIdPutRequest instance,
) => <String, dynamic>{
  'roomNumber': ?instance.roomNumber,
  'floorId': ?instance.floorId,
  'sharingType': ?instance.sharingType,
  'monthlyRent': ?instance.monthlyRent,
  'description': ?instance.description,
  'photos': ?instance.photos,
  'isActive': ?instance.isActive,
  'roomAmenities': ?instance.roomAmenities?.map((e) => e.toJson()).toList(),
};
