//
// AUTO-GENERATED FILE, DO NOT MODIFY!
//

// ignore_for_file: unused_element
import 'package:json_annotation/json_annotation.dart';

part 'api_v1_notices_post_request.g.dart';


@JsonSerializable(
  checked: true,
  createToJson: true,
  disallowUnrecognizedKeys: false,
  explicitToJson: true,
)
class ApiV1NoticesPostRequest {
  /// Returns a new [ApiV1NoticesPostRequest] instance.
  ApiV1NoticesPostRequest({

    required  this.title,

    required  this.content,

     this.pinned = false,

    required  this.targetType,

     this.targetIds,
  });

  @JsonKey(
    
    name: r'title',
    required: true,
    includeIfNull: false,
  )


  final String title;



  @JsonKey(
    
    name: r'content',
    required: true,
    includeIfNull: false,
  )


  final String content;



  @JsonKey(
    defaultValue: false,
    name: r'pinned',
    required: false,
    includeIfNull: false,
  )


  final bool? pinned;



  @JsonKey(
    
    name: r'targetType',
    required: true,
    includeIfNull: false,
  )


  final ApiV1NoticesPostRequestTargetTypeEnum targetType;



  @JsonKey(
    
    name: r'targetIds',
    required: false,
    includeIfNull: false,
  )


  final List<String>? targetIds;





    @override
    bool operator ==(Object other) => identical(this, other) || other is ApiV1NoticesPostRequest &&
      other.title == title &&
      other.content == content &&
      other.pinned == pinned &&
      other.targetType == targetType &&
      other.targetIds == targetIds;

    @override
    int get hashCode =>
        title.hashCode +
        content.hashCode +
        pinned.hashCode +
        targetType.hashCode +
        targetIds.hashCode;

  factory ApiV1NoticesPostRequest.fromJson(Map<String, dynamic> json) => _$ApiV1NoticesPostRequestFromJson(json);

  Map<String, dynamic> toJson() => _$ApiV1NoticesPostRequestToJson(this);

  @override
  String toString() {
    return toJson().toString();
  }

}


enum ApiV1NoticesPostRequestTargetTypeEnum {
@JsonValue(r'all')
all(r'all'),
@JsonValue(r'floor')
floor(r'floor'),
@JsonValue(r'room')
room(r'room'),
@JsonValue(r'individual')
individual(r'individual');

const ApiV1NoticesPostRequestTargetTypeEnum(this.value);

final String value;

@override
String toString() => value;
}


