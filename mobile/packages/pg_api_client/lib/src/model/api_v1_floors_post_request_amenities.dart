//
// AUTO-GENERATED FILE, DO NOT MODIFY!
//

// ignore_for_file: unused_element
import 'package:json_annotation/json_annotation.dart';

part 'api_v1_floors_post_request_amenities.g.dart';


@JsonSerializable(
  checked: true,
  createToJson: true,
  disallowUnrecognizedKeys: false,
  explicitToJson: true,
)
class ApiV1FloorsPostRequestAmenities {
  /// Returns a new [ApiV1FloorsPostRequestAmenities] instance.
  ApiV1FloorsPostRequestAmenities({

     this.washingMachines,

     this.fridges,
  });

          // minimum: 0
          // maximum: 5
  @JsonKey(
    
    name: r'washingMachines',
    required: false,
    includeIfNull: false,
  )


  final int? washingMachines;



          // minimum: 0
          // maximum: 5
  @JsonKey(
    
    name: r'fridges',
    required: false,
    includeIfNull: false,
  )


  final int? fridges;





    @override
    bool operator ==(Object other) => identical(this, other) || other is ApiV1FloorsPostRequestAmenities &&
      other.washingMachines == washingMachines &&
      other.fridges == fridges;

    @override
    int get hashCode =>
        washingMachines.hashCode +
        fridges.hashCode;

  factory ApiV1FloorsPostRequestAmenities.fromJson(Map<String, dynamic> json) => _$ApiV1FloorsPostRequestAmenitiesFromJson(json);

  Map<String, dynamic> toJson() => _$ApiV1FloorsPostRequestAmenitiesToJson(this);

  @override
  String toString() {
    return toJson().toString();
  }

}

