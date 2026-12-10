//
// AUTO-GENERATED FILE, DO NOT MODIFY!
//

// ignore_for_file: unused_element
import 'package:json_annotation/json_annotation.dart';

part 'api_v1_meals_id_put_request.g.dart';


@JsonSerializable(
  checked: true,
  createToJson: true,
  disallowUnrecognizedKeys: false,
  explicitToJson: true,
)
class ApiV1MealsIdPutRequest {
  /// Returns a new [ApiV1MealsIdPutRequest] instance.
  ApiV1MealsIdPutRequest({

     this.mealType,

     this.rating,

     this.comment,

     this.status,

     this.categories,
  });

  @JsonKey(
    
    name: r'mealType',
    required: false,
    includeIfNull: false,
  )


  final ApiV1MealsIdPutRequestMealTypeEnum? mealType;



          // minimum: 1
          // maximum: 5
  @JsonKey(
    
    name: r'rating',
    required: false,
    includeIfNull: false,
  )


  final int? rating;



  @JsonKey(
    
    name: r'comment',
    required: false,
    includeIfNull: false,
  )


  final String? comment;



  @JsonKey(
    
    name: r'status',
    required: false,
    includeIfNull: false,
  )


  final ApiV1MealsIdPutRequestStatusEnum? status;



  @JsonKey(
    
    name: r'categories',
    required: false,
    includeIfNull: false,
  )


  final List<String>? categories;





    @override
    bool operator ==(Object other) => identical(this, other) || other is ApiV1MealsIdPutRequest &&
      other.mealType == mealType &&
      other.rating == rating &&
      other.comment == comment &&
      other.status == status &&
      other.categories == categories;

    @override
    int get hashCode =>
        mealType.hashCode +
        rating.hashCode +
        comment.hashCode +
        status.hashCode +
        categories.hashCode;

  factory ApiV1MealsIdPutRequest.fromJson(Map<String, dynamic> json) => _$ApiV1MealsIdPutRequestFromJson(json);

  Map<String, dynamic> toJson() => _$ApiV1MealsIdPutRequestToJson(this);

  @override
  String toString() {
    return toJson().toString();
  }

}


enum ApiV1MealsIdPutRequestMealTypeEnum {
@JsonValue(r'breakfast')
breakfast(r'breakfast'),
@JsonValue(r'lunch')
lunch(r'lunch'),
@JsonValue(r'dinner')
dinner(r'dinner');

const ApiV1MealsIdPutRequestMealTypeEnum(this.value);

final String value;

@override
String toString() => value;
}



enum ApiV1MealsIdPutRequestStatusEnum {
@JsonValue(r'submitted')
submitted(r'submitted'),
@JsonValue(r'acknowledged')
acknowledged(r'acknowledged'),
@JsonValue(r'actioned')
actioned(r'actioned');

const ApiV1MealsIdPutRequestStatusEnum(this.value);

final String value;

@override
String toString() => value;
}


