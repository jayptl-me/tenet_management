//
// AUTO-GENERATED FILE, DO NOT MODIFY!
//

// ignore_for_file: unused_element
import 'package:pg_api_client/src/model/api_v1_menus_post_request_meals.dart';
import 'package:json_annotation/json_annotation.dart';

part 'api_v1_menus_post_request.g.dart';


@JsonSerializable(
  checked: true,
  createToJson: true,
  disallowUnrecognizedKeys: false,
  explicitToJson: true,
)
class ApiV1MenusPostRequest {
  /// Returns a new [ApiV1MenusPostRequest] instance.
  ApiV1MenusPostRequest({

    required  this.date,

    required  this.meals,
  });

  @JsonKey(
    
    name: r'date',
    required: true,
    includeIfNull: false,
  )


  final String date;



  @JsonKey(
    
    name: r'meals',
    required: true,
    includeIfNull: false,
  )


  final ApiV1MenusPostRequestMeals meals;





    @override
    bool operator ==(Object other) => identical(this, other) || other is ApiV1MenusPostRequest &&
      other.date == date &&
      other.meals == meals;

    @override
    int get hashCode =>
        date.hashCode +
        meals.hashCode;

  factory ApiV1MenusPostRequest.fromJson(Map<String, dynamic> json) => _$ApiV1MenusPostRequestFromJson(json);

  Map<String, dynamic> toJson() => _$ApiV1MenusPostRequestToJson(this);

  @override
  String toString() {
    return toJson().toString();
  }

}

