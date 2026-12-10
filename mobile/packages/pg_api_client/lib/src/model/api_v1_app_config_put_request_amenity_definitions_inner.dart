//
// AUTO-GENERATED FILE, DO NOT MODIFY!
//

// ignore_for_file: unused_element
import 'package:json_annotation/json_annotation.dart';

part 'api_v1_app_config_put_request_amenity_definitions_inner.g.dart';


@JsonSerializable(
  checked: true,
  createToJson: true,
  disallowUnrecognizedKeys: false,
  explicitToJson: true,
)
class ApiV1AppConfigPutRequestAmenityDefinitionsInner {
  /// Returns a new [ApiV1AppConfigPutRequestAmenityDefinitionsInner] instance.
  ApiV1AppConfigPutRequestAmenityDefinitionsInner({

    required  this.key,

    required  this.label,

    required  this.icon,

    required  this.category,

     this.showAsStatusLabel = false,

     this.isPerFloor = true,

     this.maxPerFloor,

     this.applicableComplaintCategories,
  });

  @JsonKey(
    
    name: r'key',
    required: true,
    includeIfNull: false,
  )


  final String key;



  @JsonKey(
    
    name: r'label',
    required: true,
    includeIfNull: false,
  )


  final String label;



  @JsonKey(
    
    name: r'icon',
    required: true,
    includeIfNull: false,
  )


  final String icon;



  @JsonKey(
    
    name: r'category',
    required: true,
    includeIfNull: false,
  )


  final ApiV1AppConfigPutRequestAmenityDefinitionsInnerCategoryEnum category;



  @JsonKey(
    defaultValue: false,
    name: r'showAsStatusLabel',
    required: false,
    includeIfNull: false,
  )


  final bool? showAsStatusLabel;



  @JsonKey(
    defaultValue: true,
    name: r'isPerFloor',
    required: false,
    includeIfNull: false,
  )


  final bool? isPerFloor;



          // minimum: 0
          // maximum: 10
  @JsonKey(
    
    name: r'maxPerFloor',
    required: false,
    includeIfNull: false,
  )


  final int? maxPerFloor;



  @JsonKey(
    
    name: r'applicableComplaintCategories',
    required: false,
    includeIfNull: false,
  )


  final List<String>? applicableComplaintCategories;





    @override
    bool operator ==(Object other) => identical(this, other) || other is ApiV1AppConfigPutRequestAmenityDefinitionsInner &&
      other.key == key &&
      other.label == label &&
      other.icon == icon &&
      other.category == category &&
      other.showAsStatusLabel == showAsStatusLabel &&
      other.isPerFloor == isPerFloor &&
      other.maxPerFloor == maxPerFloor &&
      other.applicableComplaintCategories == applicableComplaintCategories;

    @override
    int get hashCode =>
        key.hashCode +
        label.hashCode +
        icon.hashCode +
        category.hashCode +
        showAsStatusLabel.hashCode +
        isPerFloor.hashCode +
        maxPerFloor.hashCode +
        applicableComplaintCategories.hashCode;

  factory ApiV1AppConfigPutRequestAmenityDefinitionsInner.fromJson(Map<String, dynamic> json) => _$ApiV1AppConfigPutRequestAmenityDefinitionsInnerFromJson(json);

  Map<String, dynamic> toJson() => _$ApiV1AppConfigPutRequestAmenityDefinitionsInnerToJson(this);

  @override
  String toString() {
    return toJson().toString();
  }

}


enum ApiV1AppConfigPutRequestAmenityDefinitionsInnerCategoryEnum {
@JsonValue(r'essential')
essential(r'essential'),
@JsonValue(r'appliance')
appliance(r'appliance'),
@JsonValue(r'furnishing')
furnishing(r'furnishing'),
@JsonValue(r'other')
other(r'other');

const ApiV1AppConfigPutRequestAmenityDefinitionsInnerCategoryEnum(this.value);

final String value;

@override
String toString() => value;
}


