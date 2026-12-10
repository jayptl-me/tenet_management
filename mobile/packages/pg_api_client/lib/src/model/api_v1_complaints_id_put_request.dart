//
// AUTO-GENERATED FILE, DO NOT MODIFY!
//

// ignore_for_file: unused_element
import 'package:json_annotation/json_annotation.dart';

part 'api_v1_complaints_id_put_request.g.dart';


@JsonSerializable(
  checked: true,
  createToJson: true,
  disallowUnrecognizedKeys: false,
  explicitToJson: true,
)
class ApiV1ComplaintsIdPutRequest {
  /// Returns a new [ApiV1ComplaintsIdPutRequest] instance.
  ApiV1ComplaintsIdPutRequest({

     this.title,

     this.description,

     this.category,

     this.priority,

     this.status,

     this.adminNotes,

     this.photos,
  });

  @JsonKey(
    
    name: r'title',
    required: false,
    includeIfNull: false,
  )


  final String? title;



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



  @JsonKey(
    
    name: r'priority',
    required: false,
    includeIfNull: false,
  )


  final ApiV1ComplaintsIdPutRequestPriorityEnum? priority;



  @JsonKey(
    
    name: r'status',
    required: false,
    includeIfNull: false,
  )


  final ApiV1ComplaintsIdPutRequestStatusEnum? status;



  @JsonKey(
    
    name: r'adminNotes',
    required: false,
    includeIfNull: false,
  )


  final String? adminNotes;



  @JsonKey(
    
    name: r'photos',
    required: false,
    includeIfNull: false,
  )


  final List<String>? photos;





    @override
    bool operator ==(Object other) => identical(this, other) || other is ApiV1ComplaintsIdPutRequest &&
      other.title == title &&
      other.description == description &&
      other.category == category &&
      other.priority == priority &&
      other.status == status &&
      other.adminNotes == adminNotes &&
      other.photos == photos;

    @override
    int get hashCode =>
        title.hashCode +
        description.hashCode +
        category.hashCode +
        priority.hashCode +
        status.hashCode +
        adminNotes.hashCode +
        photos.hashCode;

  factory ApiV1ComplaintsIdPutRequest.fromJson(Map<String, dynamic> json) => _$ApiV1ComplaintsIdPutRequestFromJson(json);

  Map<String, dynamic> toJson() => _$ApiV1ComplaintsIdPutRequestToJson(this);

  @override
  String toString() {
    return toJson().toString();
  }

}


enum ApiV1ComplaintsIdPutRequestPriorityEnum {
@JsonValue(r'low')
low(r'low'),
@JsonValue(r'medium')
medium(r'medium'),
@JsonValue(r'high')
high(r'high'),
@JsonValue(r'urgent')
urgent(r'urgent');

const ApiV1ComplaintsIdPutRequestPriorityEnum(this.value);

final String value;

@override
String toString() => value;
}



enum ApiV1ComplaintsIdPutRequestStatusEnum {
@JsonValue(r'open')
open(r'open'),
@JsonValue(r'in_progress')
inProgress(r'in_progress'),
@JsonValue(r'resolved')
resolved(r'resolved'),
@JsonValue(r'dismissed')
dismissed(r'dismissed');

const ApiV1ComplaintsIdPutRequestStatusEnum(this.value);

final String value;

@override
String toString() => value;
}


