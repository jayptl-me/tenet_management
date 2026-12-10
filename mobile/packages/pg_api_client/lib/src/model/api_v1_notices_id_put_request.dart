//
// AUTO-GENERATED FILE, DO NOT MODIFY!
//

// ignore_for_file: unused_element
import 'package:json_annotation/json_annotation.dart';

part 'api_v1_notices_id_put_request.g.dart';


@JsonSerializable(
  checked: true,
  createToJson: true,
  disallowUnrecognizedKeys: false,
  explicitToJson: true,
)
class ApiV1NoticesIdPutRequest {
  /// Returns a new [ApiV1NoticesIdPutRequest] instance.
  ApiV1NoticesIdPutRequest({

     this.title,

     this.content,

     this.pinned,

     this.targetType,

     this.targetIds,
  });

  @JsonKey(
    
    name: r'title',
    required: false,
    includeIfNull: false,
  )


  final String? title;



  @JsonKey(
    
    name: r'content',
    required: false,
    includeIfNull: false,
  )


  final String? content;



  @JsonKey(
    
    name: r'pinned',
    required: false,
    includeIfNull: false,
  )


  final bool? pinned;



  @JsonKey(
    
    name: r'targetType',
    required: false,
    includeIfNull: false,
  )


  final ApiV1NoticesIdPutRequestTargetTypeEnum? targetType;



  @JsonKey(
    
    name: r'targetIds',
    required: false,
    includeIfNull: false,
  )


  final List<String>? targetIds;





    @override
    bool operator ==(Object other) => identical(this, other) || other is ApiV1NoticesIdPutRequest &&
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

  factory ApiV1NoticesIdPutRequest.fromJson(Map<String, dynamic> json) => _$ApiV1NoticesIdPutRequestFromJson(json);

  Map<String, dynamic> toJson() => _$ApiV1NoticesIdPutRequestToJson(this);

  @override
  String toString() {
    return toJson().toString();
  }

}


enum ApiV1NoticesIdPutRequestTargetTypeEnum {
@JsonValue(r'all')
all(r'all'),
@JsonValue(r'floor')
floor(r'floor'),
@JsonValue(r'room')
room(r'room'),
@JsonValue(r'individual')
individual(r'individual');

const ApiV1NoticesIdPutRequestTargetTypeEnum(this.value);

final String value;

@override
String toString() => value;
}


