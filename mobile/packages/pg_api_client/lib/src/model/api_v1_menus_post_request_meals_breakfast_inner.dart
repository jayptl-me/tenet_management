//
// AUTO-GENERATED FILE, DO NOT MODIFY!
//

// ignore_for_file: unused_element
import 'package:json_annotation/json_annotation.dart';

part 'api_v1_menus_post_request_meals_breakfast_inner.g.dart';


@JsonSerializable(
  checked: true,
  createToJson: true,
  disallowUnrecognizedKeys: false,
  explicitToJson: true,
)
class ApiV1MenusPostRequestMealsBreakfastInner {
  /// Returns a new [ApiV1MenusPostRequestMealsBreakfastInner] instance.
  ApiV1MenusPostRequestMealsBreakfastInner({

    required  this.name,

     this.description,

     this.category,
  });

  @JsonKey(
    
    name: r'name',
    required: true,
    includeIfNull: false,
  )


  final String name;



  @JsonKey(
    
    name: r'description',
    required: false,
    includeIfNull: false,
  )


  final String? description;



  @JsonKey(
    
    name: r'category',
    required: false,
    includeIfNull: false,
  )


  final String? category;





    @override
    bool operator ==(Object other) => identical(this, other) || other is ApiV1MenusPostRequestMealsBreakfastInner &&
      other.name == name &&
      other.description == description &&
      other.category == category;

    @override
    int get hashCode =>
        name.hashCode +
        description.hashCode +
        category.hashCode;

  factory ApiV1MenusPostRequestMealsBreakfastInner.fromJson(Map<String, dynamic> json) => _$ApiV1MenusPostRequestMealsBreakfastInnerFromJson(json);

  Map<String, dynamic> toJson() => _$ApiV1MenusPostRequestMealsBreakfastInnerToJson(this);

  @override
  String toString() {
    return toJson().toString();
  }

}

