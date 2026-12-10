//
// AUTO-GENERATED FILE, DO NOT MODIFY!
//

// ignore_for_file: unused_element
import 'package:pg_api_client/src/model/api_v1_floors_post_request_amenity_counts_inner.dart';
import 'package:pg_api_client/src/model/api_v1_floors_post_request_amenities.dart';
import 'package:json_annotation/json_annotation.dart';

part 'api_v1_floors_post_request.g.dart';


@JsonSerializable(
  checked: true,
  createToJson: true,
  disallowUnrecognizedKeys: false,
  explicitToJson: true,
)
class ApiV1FloorsPostRequest {
  /// Returns a new [ApiV1FloorsPostRequest] instance.
  ApiV1FloorsPostRequest({

    required  this.floorNumber,

    required  this.label,

    required  this.totalRooms,

     this.amenityCounts,

     this.amenities,
  });

          // minimum: 0
  @JsonKey(
    
    name: r'floorNumber',
    required: true,
    includeIfNull: false,
  )


  final int floorNumber;



  @JsonKey(
    
    name: r'label',
    required: true,
    includeIfNull: false,
  )


  final String label;



          // minimum: 1
          // maximum: 50
  @JsonKey(
    
    name: r'totalRooms',
    required: true,
    includeIfNull: false,
  )


  final int totalRooms;



  @JsonKey(
    
    name: r'amenityCounts',
    required: false,
    includeIfNull: false,
  )


  final List<ApiV1FloorsPostRequestAmenityCountsInner>? amenityCounts;



  @JsonKey(
    
    name: r'amenities',
    required: false,
    includeIfNull: false,
  )


  final ApiV1FloorsPostRequestAmenities? amenities;





    @override
    bool operator ==(Object other) => identical(this, other) || other is ApiV1FloorsPostRequest &&
      other.floorNumber == floorNumber &&
      other.label == label &&
      other.totalRooms == totalRooms &&
      other.amenityCounts == amenityCounts &&
      other.amenities == amenities;

    @override
    int get hashCode =>
        floorNumber.hashCode +
        label.hashCode +
        totalRooms.hashCode +
        amenityCounts.hashCode +
        amenities.hashCode;

  factory ApiV1FloorsPostRequest.fromJson(Map<String, dynamic> json) => _$ApiV1FloorsPostRequestFromJson(json);

  Map<String, dynamic> toJson() => _$ApiV1FloorsPostRequestToJson(this);

  @override
  String toString() {
    return toJson().toString();
  }

}

