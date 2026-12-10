//
// AUTO-GENERATED FILE, DO NOT MODIFY!
//

// ignore_for_file: unused_element
import 'package:json_annotation/json_annotation.dart';

part 'api_v1_attendance_check_in_post_request.g.dart';


@JsonSerializable(
  checked: true,
  createToJson: true,
  disallowUnrecognizedKeys: false,
  explicitToJson: true,
)
class ApiV1AttendanceCheckInPostRequest {
  /// Returns a new [ApiV1AttendanceCheckInPostRequest] instance.
  ApiV1AttendanceCheckInPostRequest({

    required  this.tenantId,

     this.method,
  });

  @JsonKey(
    
    name: r'tenantId',
    required: true,
    includeIfNull: false,
  )


  final String tenantId;



  @JsonKey(
    
    name: r'method',
    required: false,
    includeIfNull: false,
  )


  final ApiV1AttendanceCheckInPostRequestMethodEnum? method;





    @override
    bool operator ==(Object other) => identical(this, other) || other is ApiV1AttendanceCheckInPostRequest &&
      other.tenantId == tenantId &&
      other.method == method;

    @override
    int get hashCode =>
        tenantId.hashCode +
        method.hashCode;

  factory ApiV1AttendanceCheckInPostRequest.fromJson(Map<String, dynamic> json) => _$ApiV1AttendanceCheckInPostRequestFromJson(json);

  Map<String, dynamic> toJson() => _$ApiV1AttendanceCheckInPostRequestToJson(this);

  @override
  String toString() {
    return toJson().toString();
  }

}


enum ApiV1AttendanceCheckInPostRequestMethodEnum {
@JsonValue(r'manual')
manual(r'manual'),
@JsonValue(r'qr')
qr(r'qr'),
@JsonValue(r'app')
app(r'app');

const ApiV1AttendanceCheckInPostRequestMethodEnum(this.value);

final String value;

@override
String toString() => value;
}


