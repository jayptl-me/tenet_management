//
// AUTO-GENERATED FILE, DO NOT MODIFY!
//

// ignore_for_file: unused_element
import 'package:json_annotation/json_annotation.dart';

part 'api_v1_services_post_request.g.dart';


@JsonSerializable(
  checked: true,
  createToJson: true,
  disallowUnrecognizedKeys: false,
  explicitToJson: true,
)
class ApiV1ServicesPostRequest {
  /// Returns a new [ApiV1ServicesPostRequest] instance.
  ApiV1ServicesPostRequest({

    required  this.floorId,

    required  this.serviceType,

     this.status,

     this.note,
  });

  @JsonKey(
    
    name: r'floorId',
    required: true,
    includeIfNull: false,
  )


  final String floorId;



  @JsonKey(
    
    name: r'serviceType',
    required: true,
    includeIfNull: false,
  )


  final String serviceType;



  @JsonKey(
    
    name: r'status',
    required: false,
    includeIfNull: false,
  )


  final ApiV1ServicesPostRequestStatusEnum? status;



  @JsonKey(
    
    name: r'note',
    required: false,
    includeIfNull: false,
  )


  final String? note;





    @override
    bool operator ==(Object other) => identical(this, other) || other is ApiV1ServicesPostRequest &&
      other.floorId == floorId &&
      other.serviceType == serviceType &&
      other.status == status &&
      other.note == note;

    @override
    int get hashCode =>
        floorId.hashCode +
        serviceType.hashCode +
        status.hashCode +
        note.hashCode;

  factory ApiV1ServicesPostRequest.fromJson(Map<String, dynamic> json) => _$ApiV1ServicesPostRequestFromJson(json);

  Map<String, dynamic> toJson() => _$ApiV1ServicesPostRequestToJson(this);

  @override
  String toString() {
    return toJson().toString();
  }

}


enum ApiV1ServicesPostRequestStatusEnum {
@JsonValue(r'operational')
operational(r'operational'),
@JsonValue(r'degraded')
degraded(r'degraded'),
@JsonValue(r'down')
down(r'down');

const ApiV1ServicesPostRequestStatusEnum(this.value);

final String value;

@override
String toString() => value;
}


