//
// AUTO-GENERATED FILE, DO NOT MODIFY!
//

// ignore_for_file: unused_element
import 'package:json_annotation/json_annotation.dart';

part 'api_v1_attendance_check_out_post_request.g.dart';


@JsonSerializable(
  checked: true,
  createToJson: true,
  disallowUnrecognizedKeys: false,
  explicitToJson: true,
)
class ApiV1AttendanceCheckOutPostRequest {
  /// Returns a new [ApiV1AttendanceCheckOutPostRequest] instance.
  ApiV1AttendanceCheckOutPostRequest({

    required  this.tenantId,
  });

  @JsonKey(
    
    name: r'tenantId',
    required: true,
    includeIfNull: false,
  )


  final String tenantId;





    @override
    bool operator ==(Object other) => identical(this, other) || other is ApiV1AttendanceCheckOutPostRequest &&
      other.tenantId == tenantId;

    @override
    int get hashCode =>
        tenantId.hashCode;

  factory ApiV1AttendanceCheckOutPostRequest.fromJson(Map<String, dynamic> json) => _$ApiV1AttendanceCheckOutPostRequestFromJson(json);

  Map<String, dynamic> toJson() => _$ApiV1AttendanceCheckOutPostRequestToJson(this);

  @override
  String toString() {
    return toJson().toString();
  }

}

