//
// AUTO-GENERATED FILE, DO NOT MODIFY!
//

// ignore_for_file: unused_element
import 'package:pg_api_client/src/model/api_v1_menus_post_request_meals_breakfast_inner.dart';
import 'package:json_annotation/json_annotation.dart';

part 'api_v1_menus_post_request_meals.g.dart';


@JsonSerializable(
  checked: true,
  createToJson: true,
  disallowUnrecognizedKeys: false,
  explicitToJson: true,
)
class ApiV1MenusPostRequestMeals {
  /// Returns a new [ApiV1MenusPostRequestMeals] instance.
  ApiV1MenusPostRequestMeals({

     this.breakfast,

     this.lunch,

     this.dinner,

     this.snacks,
  });

  @JsonKey(
    
    name: r'breakfast',
    required: false,
    includeIfNull: false,
  )


  final List<ApiV1MenusPostRequestMealsBreakfastInner>? breakfast;



  @JsonKey(
    
    name: r'lunch',
    required: false,
    includeIfNull: false,
  )


  final List<ApiV1MenusPostRequestMealsBreakfastInner>? lunch;



  @JsonKey(
    
    name: r'dinner',
    required: false,
    includeIfNull: false,
  )


  final List<ApiV1MenusPostRequestMealsBreakfastInner>? dinner;



  @JsonKey(
    
    name: r'snacks',
    required: false,
    includeIfNull: false,
  )


  final List<ApiV1MenusPostRequestMealsBreakfastInner>? snacks;





    @override
    bool operator ==(Object other) => identical(this, other) || other is ApiV1MenusPostRequestMeals &&
      other.breakfast == breakfast &&
      other.lunch == lunch &&
      other.dinner == dinner &&
      other.snacks == snacks;

    @override
    int get hashCode =>
        breakfast.hashCode +
        lunch.hashCode +
        dinner.hashCode +
        snacks.hashCode;

  factory ApiV1MenusPostRequestMeals.fromJson(Map<String, dynamic> json) => _$ApiV1MenusPostRequestMealsFromJson(json);

  Map<String, dynamic> toJson() => _$ApiV1MenusPostRequestMealsToJson(this);

  @override
  String toString() {
    return toJson().toString();
  }

}

