//
// AUTO-GENERATED FILE, DO NOT MODIFY!
//

// ignore_for_file: unused_element
import 'package:json_annotation/json_annotation.dart';

part 'api_v1_enquiries_id_status_put_request.g.dart';


@JsonSerializable(
  checked: true,
  createToJson: true,
  disallowUnrecognizedKeys: false,
  explicitToJson: true,
)
class ApiV1EnquiriesIdStatusPutRequest {
  /// Returns a new [ApiV1EnquiriesIdStatusPutRequest] instance.
  ApiV1EnquiriesIdStatusPutRequest({

    required  this.status,

     this.notes,
  });

  @JsonKey(
    
    name: r'status',
    required: true,
    includeIfNull: false,
  )


  final ApiV1EnquiriesIdStatusPutRequestStatusEnum status;



  @JsonKey(
    
    name: r'notes',
    required: false,
    includeIfNull: false,
  )


  final String? notes;





    @override
    bool operator ==(Object other) => identical(this, other) || other is ApiV1EnquiriesIdStatusPutRequest &&
      other.status == status &&
      other.notes == notes;

    @override
    int get hashCode =>
        status.hashCode +
        notes.hashCode;

  factory ApiV1EnquiriesIdStatusPutRequest.fromJson(Map<String, dynamic> json) => _$ApiV1EnquiriesIdStatusPutRequestFromJson(json);

  Map<String, dynamic> toJson() => _$ApiV1EnquiriesIdStatusPutRequestToJson(this);

  @override
  String toString() {
    return toJson().toString();
  }

}


enum ApiV1EnquiriesIdStatusPutRequestStatusEnum {
@JsonValue(r'new')
new_(r'new'),
@JsonValue(r'contacted')
contacted(r'contacted'),
@JsonValue(r'converted')
converted(r'converted'),
@JsonValue(r'lost')
lost(r'lost');

const ApiV1EnquiriesIdStatusPutRequestStatusEnum(this.value);

final String value;

@override
String toString() => value;
}


