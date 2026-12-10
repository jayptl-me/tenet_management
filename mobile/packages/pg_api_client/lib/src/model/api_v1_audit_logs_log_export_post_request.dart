//
// AUTO-GENERATED FILE, DO NOT MODIFY!
//

// ignore_for_file: unused_element
import 'package:json_annotation/json_annotation.dart';

part 'api_v1_audit_logs_log_export_post_request.g.dart';


@JsonSerializable(
  checked: true,
  createToJson: true,
  disallowUnrecognizedKeys: false,
  explicitToJson: true,
)
class ApiV1AuditLogsLogExportPostRequest {
  /// Returns a new [ApiV1AuditLogsLogExportPostRequest] instance.
  ApiV1AuditLogsLogExportPostRequest({

    required  this.resource,

     this.recordCount,

     this.format,
  });

  @JsonKey(
    
    name: r'resource',
    required: true,
    includeIfNull: false,
  )


  final String resource;



          // minimum: 0
  @JsonKey(
    
    name: r'recordCount',
    required: false,
    includeIfNull: false,
  )


  final int? recordCount;



  @JsonKey(
    
    name: r'format',
    required: false,
    includeIfNull: false,
  )


  final ApiV1AuditLogsLogExportPostRequestFormatEnum? format;





    @override
    bool operator ==(Object other) => identical(this, other) || other is ApiV1AuditLogsLogExportPostRequest &&
      other.resource == resource &&
      other.recordCount == recordCount &&
      other.format == format;

    @override
    int get hashCode =>
        resource.hashCode +
        recordCount.hashCode +
        format.hashCode;

  factory ApiV1AuditLogsLogExportPostRequest.fromJson(Map<String, dynamic> json) => _$ApiV1AuditLogsLogExportPostRequestFromJson(json);

  Map<String, dynamic> toJson() => _$ApiV1AuditLogsLogExportPostRequestToJson(this);

  @override
  String toString() {
    return toJson().toString();
  }

}


enum ApiV1AuditLogsLogExportPostRequestFormatEnum {
@JsonValue(r'csv')
csv(r'csv'),
@JsonValue(r'json')
json(r'json');

const ApiV1AuditLogsLogExportPostRequestFormatEnum(this.value);

final String value;

@override
String toString() => value;
}


