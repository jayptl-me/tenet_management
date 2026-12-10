//
// AUTO-GENERATED FILE, DO NOT MODIFY!
//

// ignore_for_file: unused_element
import 'package:json_annotation/json_annotation.dart';

part 'api_v1_enquiries_id_put_request.g.dart';


@JsonSerializable(
  checked: true,
  createToJson: true,
  disallowUnrecognizedKeys: false,
  explicitToJson: true,
)
class ApiV1EnquiriesIdPutRequest {
  /// Returns a new [ApiV1EnquiriesIdPutRequest] instance.
  ApiV1EnquiriesIdPutRequest({

     this.name,

     this.phone,

     this.email,

     this.message,

     this.source_,

     this.status,

     this.notes,

     this.preferredSharing,
  });

  @JsonKey(
    
    name: r'name',
    required: false,
    includeIfNull: false,
  )


  final String? name;



  @JsonKey(
    
    name: r'phone',
    required: false,
    includeIfNull: false,
  )


  final String? phone;



  @JsonKey(
    
    name: r'email',
    required: false,
    includeIfNull: false,
  )


  final String? email;



  @JsonKey(
    
    name: r'message',
    required: false,
    includeIfNull: false,
  )


  final String? message;



  @JsonKey(
    
    name: r'source',
    required: false,
    includeIfNull: false,
  )


  final ApiV1EnquiriesIdPutRequestSource_Enum? source_;



  @JsonKey(
    
    name: r'status',
    required: false,
    includeIfNull: false,
  )


  final ApiV1EnquiriesIdPutRequestStatusEnum? status;



  @JsonKey(
    
    name: r'notes',
    required: false,
    includeIfNull: false,
  )


  final String? notes;



  @JsonKey(
    
    name: r'preferredSharing',
    required: false,
    includeIfNull: false,
  )


  final ApiV1EnquiriesIdPutRequestPreferredSharingEnum? preferredSharing;





    @override
    bool operator ==(Object other) => identical(this, other) || other is ApiV1EnquiriesIdPutRequest &&
      other.name == name &&
      other.phone == phone &&
      other.email == email &&
      other.message == message &&
      other.source_ == source_ &&
      other.status == status &&
      other.notes == notes &&
      other.preferredSharing == preferredSharing;

    @override
    int get hashCode =>
        name.hashCode +
        phone.hashCode +
        email.hashCode +
        message.hashCode +
        source_.hashCode +
        status.hashCode +
        notes.hashCode +
        preferredSharing.hashCode;

  factory ApiV1EnquiriesIdPutRequest.fromJson(Map<String, dynamic> json) => _$ApiV1EnquiriesIdPutRequestFromJson(json);

  Map<String, dynamic> toJson() => _$ApiV1EnquiriesIdPutRequestToJson(this);

  @override
  String toString() {
    return toJson().toString();
  }

}


enum ApiV1EnquiriesIdPutRequestSource_Enum {
@JsonValue(r'landing_page')
landingPage(r'landing_page'),
@JsonValue(r'referral')
referral(r'referral'),
@JsonValue(r'walk_in')
walkIn(r'walk_in'),
@JsonValue(r'phone_call')
phoneCall(r'phone_call'),
@JsonValue(r'other')
other(r'other');

const ApiV1EnquiriesIdPutRequestSource_Enum(this.value);

final String value;

@override
String toString() => value;
}



enum ApiV1EnquiriesIdPutRequestStatusEnum {
@JsonValue(r'new')
new_(r'new'),
@JsonValue(r'contacted')
contacted(r'contacted'),
@JsonValue(r'converted')
converted(r'converted'),
@JsonValue(r'lost')
lost(r'lost');

const ApiV1EnquiriesIdPutRequestStatusEnum(this.value);

final String value;

@override
String toString() => value;
}



enum ApiV1EnquiriesIdPutRequestPreferredSharingEnum {
@JsonValue(r'2')
n2(r'2'),
@JsonValue(r'3')
n3(r'3'),
@JsonValue(r'4')
n4(r'4'),
@JsonValue(r'single')
single(r'single');

const ApiV1EnquiriesIdPutRequestPreferredSharingEnum(this.value);

final String value;

@override
String toString() => value;
}


