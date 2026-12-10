//
// AUTO-GENERATED FILE, DO NOT MODIFY!
//

// ignore_for_file: unused_element
import 'package:json_annotation/json_annotation.dart';

part 'api_v1_rooms_post_request_room_amenities_inner.g.dart';


@JsonSerializable(
  checked: true,
  createToJson: true,
  disallowUnrecognizedKeys: false,
  explicitToJson: true,
)
class ApiV1RoomsPostRequestRoomAmenitiesInner {
  /// Returns a new [ApiV1RoomsPostRequestRoomAmenitiesInner] instance.
  ApiV1RoomsPostRequestRoomAmenitiesInner({

    required  this.amenityKey,

    required  this.status,
  });

  @JsonKey(
    
    name: r'amenityKey',
    required: true,
    includeIfNull: false,
  )


  final String amenityKey;



  @JsonKey(
    
    name: r'status',
    required: true,
    includeIfNull: false,
  )


  final ApiV1RoomsPostRequestRoomAmenitiesInnerStatusEnum status;





    @override
    bool operator ==(Object other) => identical(this, other) || other is ApiV1RoomsPostRequestRoomAmenitiesInner &&
      other.amenityKey == amenityKey &&
      other.status == status;

    @override
    int get hashCode =>
        amenityKey.hashCode +
        status.hashCode;

  factory ApiV1RoomsPostRequestRoomAmenitiesInner.fromJson(Map<String, dynamic> json) => _$ApiV1RoomsPostRequestRoomAmenitiesInnerFromJson(json);

  Map<String, dynamic> toJson() => _$ApiV1RoomsPostRequestRoomAmenitiesInnerToJson(this);

  @override
  String toString() {
    return toJson().toString();
  }

}


enum ApiV1RoomsPostRequestRoomAmenitiesInnerStatusEnum {
@JsonValue(r'operational')
operational(r'operational'),
@JsonValue(r'degraded')
degraded(r'degraded'),
@JsonValue(r'down')
down(r'down');

const ApiV1RoomsPostRequestRoomAmenitiesInnerStatusEnum(this.value);

final String value;

@override
String toString() => value;
}


