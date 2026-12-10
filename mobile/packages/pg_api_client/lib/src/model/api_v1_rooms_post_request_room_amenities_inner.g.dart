// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'api_v1_rooms_post_request_room_amenities_inner.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

ApiV1RoomsPostRequestRoomAmenitiesInner
_$ApiV1RoomsPostRequestRoomAmenitiesInnerFromJson(Map<String, dynamic> json) =>
    $checkedCreate('ApiV1RoomsPostRequestRoomAmenitiesInner', json, (
      $checkedConvert,
    ) {
      $checkKeys(json, requiredKeys: const ['amenityKey', 'status']);
      final val = ApiV1RoomsPostRequestRoomAmenitiesInner(
        amenityKey: $checkedConvert('amenityKey', (v) => v as String),
        status: $checkedConvert(
          'status',
          (v) => $enumDecode(
            _$ApiV1RoomsPostRequestRoomAmenitiesInnerStatusEnumEnumMap,
            v,
          ),
        ),
      );
      return val;
    });

Map<String, dynamic> _$ApiV1RoomsPostRequestRoomAmenitiesInnerToJson(
  ApiV1RoomsPostRequestRoomAmenitiesInner instance,
) => <String, dynamic>{
  'amenityKey': instance.amenityKey,
  'status':
      _$ApiV1RoomsPostRequestRoomAmenitiesInnerStatusEnumEnumMap[instance
          .status]!,
};

const _$ApiV1RoomsPostRequestRoomAmenitiesInnerStatusEnumEnumMap = {
  ApiV1RoomsPostRequestRoomAmenitiesInnerStatusEnum.operational: 'operational',
  ApiV1RoomsPostRequestRoomAmenitiesInnerStatusEnum.degraded: 'degraded',
  ApiV1RoomsPostRequestRoomAmenitiesInnerStatusEnum.down: 'down',
};
