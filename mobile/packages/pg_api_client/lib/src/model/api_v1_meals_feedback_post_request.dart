//
// AUTO-GENERATED FILE, DO NOT MODIFY!
//

// ignore_for_file: unused_element
import 'package:json_annotation/json_annotation.dart';

part 'api_v1_meals_feedback_post_request.g.dart';


@JsonSerializable(
  checked: true,
  createToJson: true,
  disallowUnrecognizedKeys: false,
  explicitToJson: true,
)
class ApiV1MealsFeedbackPostRequest {
  /// Returns a new [ApiV1MealsFeedbackPostRequest] instance.
  ApiV1MealsFeedbackPostRequest({

    required  this.date,

    required  this.mealType,

    required  this.rating,

    required  this.categories,

     this.comment,
  });

  @JsonKey(
    
    name: r'date',
    required: true,
    includeIfNull: false,
  )


  final String date;



  @JsonKey(
    
    name: r'mealType',
    required: true,
    includeIfNull: false,
  )


  final ApiV1MealsFeedbackPostRequestMealTypeEnum mealType;



          // minimum: 1
          // maximum: 5
  @JsonKey(
    
    name: r'rating',
    required: true,
    includeIfNull: false,
  )


  final int rating;



  @JsonKey(
    
    name: r'categories',
    required: true,
    includeIfNull: false,
  )


  final List<String> categories;



  @JsonKey(
    
    name: r'comment',
    required: false,
    includeIfNull: false,
  )


  final String? comment;





    @override
    bool operator ==(Object other) => identical(this, other) || other is ApiV1MealsFeedbackPostRequest &&
      other.date == date &&
      other.mealType == mealType &&
      other.rating == rating &&
      other.categories == categories &&
      other.comment == comment;

    @override
    int get hashCode =>
        date.hashCode +
        mealType.hashCode +
        rating.hashCode +
        categories.hashCode +
        comment.hashCode;

  factory ApiV1MealsFeedbackPostRequest.fromJson(Map<String, dynamic> json) => _$ApiV1MealsFeedbackPostRequestFromJson(json);

  Map<String, dynamic> toJson() => _$ApiV1MealsFeedbackPostRequestToJson(this);

  @override
  String toString() {
    return toJson().toString();
  }

}


enum ApiV1MealsFeedbackPostRequestMealTypeEnum {
@JsonValue(r'breakfast')
breakfast(r'breakfast'),
@JsonValue(r'lunch')
lunch(r'lunch'),
@JsonValue(r'dinner')
dinner(r'dinner');

const ApiV1MealsFeedbackPostRequestMealTypeEnum(this.value);

final String value;

@override
String toString() => value;
}


