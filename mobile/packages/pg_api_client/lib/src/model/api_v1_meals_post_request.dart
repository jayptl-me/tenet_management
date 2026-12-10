//
// AUTO-GENERATED FILE, DO NOT MODIFY!
//

// ignore_for_file: unused_element
import 'package:json_annotation/json_annotation.dart';

part 'api_v1_meals_post_request.g.dart';


@JsonSerializable(
  checked: true,
  createToJson: true,
  disallowUnrecognizedKeys: false,
  explicitToJson: true,
)
class ApiV1MealsPostRequest {
  /// Returns a new [ApiV1MealsPostRequest] instance.
  ApiV1MealsPostRequest({

    required  this.tenantId,

    required  this.date,

    required  this.mealType,

    required  this.rating,

     this.categories,

     this.comment,
  });

  @JsonKey(
    
    name: r'tenantId',
    required: true,
    includeIfNull: false,
  )


  final String tenantId;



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


  final ApiV1MealsPostRequestMealTypeEnum mealType;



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
    required: false,
    includeIfNull: false,
  )


  final List<String>? categories;



  @JsonKey(
    
    name: r'comment',
    required: false,
    includeIfNull: false,
  )


  final String? comment;





    @override
    bool operator ==(Object other) => identical(this, other) || other is ApiV1MealsPostRequest &&
      other.tenantId == tenantId &&
      other.date == date &&
      other.mealType == mealType &&
      other.rating == rating &&
      other.categories == categories &&
      other.comment == comment;

    @override
    int get hashCode =>
        tenantId.hashCode +
        date.hashCode +
        mealType.hashCode +
        rating.hashCode +
        categories.hashCode +
        comment.hashCode;

  factory ApiV1MealsPostRequest.fromJson(Map<String, dynamic> json) => _$ApiV1MealsPostRequestFromJson(json);

  Map<String, dynamic> toJson() => _$ApiV1MealsPostRequestToJson(this);

  @override
  String toString() {
    return toJson().toString();
  }

}


enum ApiV1MealsPostRequestMealTypeEnum {
@JsonValue(r'breakfast')
breakfast(r'breakfast'),
@JsonValue(r'lunch')
lunch(r'lunch'),
@JsonValue(r'dinner')
dinner(r'dinner');

const ApiV1MealsPostRequestMealTypeEnum(this.value);

final String value;

@override
String toString() => value;
}


