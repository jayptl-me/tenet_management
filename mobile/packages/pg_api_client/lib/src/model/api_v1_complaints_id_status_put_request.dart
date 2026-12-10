//
// AUTO-GENERATED FILE, DO NOT MODIFY!
//

// ignore_for_file: unused_element
import 'package:json_annotation/json_annotation.dart';

part 'api_v1_complaints_id_status_put_request.g.dart';


@JsonSerializable(
  checked: true,
  createToJson: true,
  disallowUnrecognizedKeys: false,
  explicitToJson: true,
)
class ApiV1ComplaintsIdStatusPutRequest {
  /// Returns a new [ApiV1ComplaintsIdStatusPutRequest] instance.
  ApiV1ComplaintsIdStatusPutRequest({

    required  this.status,

     this.adminNotes,
  });

  @JsonKey(
    
    name: r'status',
    required: true,
    includeIfNull: false,
  )


  final ApiV1ComplaintsIdStatusPutRequestStatusEnum status;



  @JsonKey(
    
    name: r'adminNotes',
    required: false,
    includeIfNull: false,
  )


  final String? adminNotes;





    @override
    bool operator ==(Object other) => identical(this, other) || other is ApiV1ComplaintsIdStatusPutRequest &&
      other.status == status &&
      other.adminNotes == adminNotes;

    @override
    int get hashCode =>
        status.hashCode +
        adminNotes.hashCode;

  factory ApiV1ComplaintsIdStatusPutRequest.fromJson(Map<String, dynamic> json) => _$ApiV1ComplaintsIdStatusPutRequestFromJson(json);

  Map<String, dynamic> toJson() => _$ApiV1ComplaintsIdStatusPutRequestToJson(this);

  @override
  String toString() {
    return toJson().toString();
  }

}


enum ApiV1ComplaintsIdStatusPutRequestStatusEnum {
@JsonValue(r'open')
open(r'open'),
@JsonValue(r'in_progress')
inProgress(r'in_progress'),
@JsonValue(r'resolved')
resolved(r'resolved'),
@JsonValue(r'dismissed')
dismissed(r'dismissed');

const ApiV1ComplaintsIdStatusPutRequestStatusEnum(this.value);

final String value;

@override
String toString() => value;
}


