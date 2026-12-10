//
// AUTO-GENERATED FILE, DO NOT MODIFY!
//

// ignore_for_file: unused_element
import 'package:pg_api_client/src/model/api_v1_rooms_post_request_room_amenities_inner.dart';
import 'package:json_annotation/json_annotation.dart';

part 'api_v1_rooms_post_request.g.dart';


@JsonSerializable(
  checked: true,
  createToJson: true,
  disallowUnrecognizedKeys: false,
  explicitToJson: true,
)
class ApiV1RoomsPostRequest {
  /// Returns a new [ApiV1RoomsPostRequest] instance.
  ApiV1RoomsPostRequest({

    required  this.roomNumber,

    required  this.floorId,

    required  this.sharingType,

    required  this.monthlyRent,

     this.description,

     this.photos,

     this.roomAmenities,
  });

  @JsonKey(
    
    name: r'roomNumber',
    required: true,
    includeIfNull: false,
  )


  final String roomNumber;



  @JsonKey(
    
    name: r'floorId',
    required: true,
    includeIfNull: false,
  )


  final String floorId;



  @JsonKey(
    
    name: r'sharingType',
    required: true,
    includeIfNull: false,
  )


  final num sharingType;



          // minimum: 1000
          // maximum: 50000
  @JsonKey(
    
    name: r'monthlyRent',
    required: true,
    includeIfNull: false,
  )


  final num monthlyRent;



  @JsonKey(
    
    name: r'description',
    required: false,
    includeIfNull: false,
  )


  final String? description;



  @JsonKey(
    
    name: r'photos',
    required: false,
    includeIfNull: false,
  )


  final List<String>? photos;



  @JsonKey(
    
    name: r'roomAmenities',
    required: false,
    includeIfNull: false,
  )


  final List<ApiV1RoomsPostRequestRoomAmenitiesInner>? roomAmenities;





    @override
    bool operator ==(Object other) => identical(this, other) || other is ApiV1RoomsPostRequest &&
      other.roomNumber == roomNumber &&
      other.floorId == floorId &&
      other.sharingType == sharingType &&
      other.monthlyRent == monthlyRent &&
      other.description == description &&
      other.photos == photos &&
      other.roomAmenities == roomAmenities;

    @override
    int get hashCode =>
        roomNumber.hashCode +
        floorId.hashCode +
        sharingType.hashCode +
        monthlyRent.hashCode +
        description.hashCode +
        photos.hashCode +
        roomAmenities.hashCode;

  factory ApiV1RoomsPostRequest.fromJson(Map<String, dynamic> json) => _$ApiV1RoomsPostRequestFromJson(json);

  Map<String, dynamic> toJson() => _$ApiV1RoomsPostRequestToJson(this);

  @override
  String toString() {
    return toJson().toString();
  }

}

