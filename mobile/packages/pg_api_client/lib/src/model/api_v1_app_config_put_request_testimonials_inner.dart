//
// AUTO-GENERATED FILE, DO NOT MODIFY!
//

// ignore_for_file: unused_element
import 'package:json_annotation/json_annotation.dart';

part 'api_v1_app_config_put_request_testimonials_inner.g.dart';


@JsonSerializable(
  checked: true,
  createToJson: true,
  disallowUnrecognizedKeys: false,
  explicitToJson: true,
)
class ApiV1AppConfigPutRequestTestimonialsInner {
  /// Returns a new [ApiV1AppConfigPutRequestTestimonialsInner] instance.
  ApiV1AppConfigPutRequestTestimonialsInner({

    required  this.name,

     this.occupation,

    required  this.rating,

    required  this.quote,
  });

  @JsonKey(
    
    name: r'name',
    required: true,
    includeIfNull: false,
  )


  final String name;



  @JsonKey(
    
    name: r'occupation',
    required: false,
    includeIfNull: false,
  )


  final String? occupation;



          // minimum: 1
          // maximum: 5
  @JsonKey(
    
    name: r'rating',
    required: true,
    includeIfNull: false,
  )


  final num rating;



  @JsonKey(
    
    name: r'quote',
    required: true,
    includeIfNull: false,
  )


  final String quote;





    @override
    bool operator ==(Object other) => identical(this, other) || other is ApiV1AppConfigPutRequestTestimonialsInner &&
      other.name == name &&
      other.occupation == occupation &&
      other.rating == rating &&
      other.quote == quote;

    @override
    int get hashCode =>
        name.hashCode +
        occupation.hashCode +
        rating.hashCode +
        quote.hashCode;

  factory ApiV1AppConfigPutRequestTestimonialsInner.fromJson(Map<String, dynamic> json) => _$ApiV1AppConfigPutRequestTestimonialsInnerFromJson(json);

  Map<String, dynamic> toJson() => _$ApiV1AppConfigPutRequestTestimonialsInnerToJson(this);

  @override
  String toString() {
    return toJson().toString();
  }

}

