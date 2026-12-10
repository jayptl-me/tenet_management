//
// AUTO-GENERATED FILE, DO NOT MODIFY!
//

// ignore_for_file: unused_element
import 'package:json_annotation/json_annotation.dart';

part 'api_v1_complaints_post_request.g.dart';


@JsonSerializable(
  checked: true,
  createToJson: true,
  disallowUnrecognizedKeys: false,
  explicitToJson: true,
)
class ApiV1ComplaintsPostRequest {
  /// Returns a new [ApiV1ComplaintsPostRequest] instance.
  ApiV1ComplaintsPostRequest({

     this.tenantId,

    required  this.roomId,

    required  this.category,

    required  this.title,

    required  this.description,

    required  this.priority,

     this.photos,
  });

  @JsonKey(
    
    name: r'tenantId',
    required: false,
    includeIfNull: false,
  )


  final String? tenantId;



  @JsonKey(
    
    name: r'roomId',
    required: true,
    includeIfNull: false,
  )


  final String roomId;



  @JsonKey(
    
    name: r'category',
    required: true,
    includeIfNull: false,
  )


  final String category;



  @JsonKey(
    
    name: r'title',
    required: true,
    includeIfNull: false,
  )


  final String title;



  @JsonKey(
    
    name: r'description',
    required: true,
    includeIfNull: false,
  )


  final String description;



  @JsonKey(
    
    name: r'priority',
    required: true,
    includeIfNull: false,
  )


  final ApiV1ComplaintsPostRequestPriorityEnum priority;



  @JsonKey(
    
    name: r'photos',
    required: false,
    includeIfNull: false,
  )


  final List<String>? photos;





    @override
    bool operator ==(Object other) => identical(this, other) || other is ApiV1ComplaintsPostRequest &&
      other.tenantId == tenantId &&
      other.roomId == roomId &&
      other.category == category &&
      other.title == title &&
      other.description == description &&
      other.priority == priority &&
      other.photos == photos;

    @override
    int get hashCode =>
        tenantId.hashCode +
        roomId.hashCode +
        category.hashCode +
        title.hashCode +
        description.hashCode +
        priority.hashCode +
        photos.hashCode;

  factory ApiV1ComplaintsPostRequest.fromJson(Map<String, dynamic> json) => _$ApiV1ComplaintsPostRequestFromJson(json);

  Map<String, dynamic> toJson() => _$ApiV1ComplaintsPostRequestToJson(this);

  @override
  String toString() {
    return toJson().toString();
  }

}


enum ApiV1ComplaintsPostRequestPriorityEnum {
@JsonValue(r'low')
low(r'low'),
@JsonValue(r'medium')
medium(r'medium'),
@JsonValue(r'high')
high(r'high'),
@JsonValue(r'urgent')
urgent(r'urgent');

const ApiV1ComplaintsPostRequestPriorityEnum(this.value);

final String value;

@override
String toString() => value;
}


