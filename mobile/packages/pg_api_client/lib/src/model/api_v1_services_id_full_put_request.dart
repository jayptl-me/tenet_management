//
// AUTO-GENERATED FILE, DO NOT MODIFY!
//

// ignore_for_file: unused_element
import 'package:json_annotation/json_annotation.dart';

part 'api_v1_services_id_full_put_request.g.dart';


@JsonSerializable(
  checked: true,
  createToJson: true,
  disallowUnrecognizedKeys: false,
  explicitToJson: true,
)
class ApiV1ServicesIdFullPutRequest {
  /// Returns a new [ApiV1ServicesIdFullPutRequest] instance.
  ApiV1ServicesIdFullPutRequest({

     this.serviceType,

     this.status,

     this.note,
  });

  @JsonKey(
    
    name: r'serviceType',
    required: false,
    includeIfNull: false,
  )


  final String? serviceType;



  @JsonKey(
    
    name: r'status',
    required: false,
    includeIfNull: false,
  )


  final ApiV1ServicesIdFullPutRequestStatusEnum? status;



  @JsonKey(
    
    name: r'note',
    required: false,
    includeIfNull: false,
  )


  final String? note;





    @override
    bool operator ==(Object other) => identical(this, other) || other is ApiV1ServicesIdFullPutRequest &&
      other.serviceType == serviceType &&
      other.status == status &&
      other.note == note;

    @override
    int get hashCode =>
        serviceType.hashCode +
        status.hashCode +
        note.hashCode;

  factory ApiV1ServicesIdFullPutRequest.fromJson(Map<String, dynamic> json) => _$ApiV1ServicesIdFullPutRequestFromJson(json);

  Map<String, dynamic> toJson() => _$ApiV1ServicesIdFullPutRequestToJson(this);

  @override
  String toString() {
    return toJson().toString();
  }

}


enum ApiV1ServicesIdFullPutRequestStatusEnum {
@JsonValue(r'operational')
operational(r'operational'),
@JsonValue(r'degraded')
degraded(r'degraded'),
@JsonValue(r'down')
down(r'down');

const ApiV1ServicesIdFullPutRequestStatusEnum(this.value);

final String value;

@override
String toString() => value;
}


