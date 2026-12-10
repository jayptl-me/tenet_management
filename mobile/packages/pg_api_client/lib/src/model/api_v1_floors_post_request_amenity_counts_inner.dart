//
// AUTO-GENERATED FILE, DO NOT MODIFY!
//

// ignore_for_file: unused_element
import 'package:json_annotation/json_annotation.dart';

part 'api_v1_floors_post_request_amenity_counts_inner.g.dart';


@JsonSerializable(
  checked: true,
  createToJson: true,
  disallowUnrecognizedKeys: false,
  explicitToJson: true,
)
class ApiV1FloorsPostRequestAmenityCountsInner {
  /// Returns a new [ApiV1FloorsPostRequestAmenityCountsInner] instance.
  ApiV1FloorsPostRequestAmenityCountsInner({

    required  this.amenityKey,

    required  this.count,
  });

  @JsonKey(
    
    name: r'amenityKey',
    required: true,
    includeIfNull: false,
  )


  final String amenityKey;



          // minimum: 0
          // maximum: 10
  @JsonKey(
    
    name: r'count',
    required: true,
    includeIfNull: false,
  )


  final int count;





    @override
    bool operator ==(Object other) => identical(this, other) || other is ApiV1FloorsPostRequestAmenityCountsInner &&
      other.amenityKey == amenityKey &&
      other.count == count;

    @override
    int get hashCode =>
        amenityKey.hashCode +
        count.hashCode;

  factory ApiV1FloorsPostRequestAmenityCountsInner.fromJson(Map<String, dynamic> json) => _$ApiV1FloorsPostRequestAmenityCountsInnerFromJson(json);

  Map<String, dynamic> toJson() => _$ApiV1FloorsPostRequestAmenityCountsInnerToJson(this);

  @override
  String toString() {
    return toJson().toString();
  }

}

