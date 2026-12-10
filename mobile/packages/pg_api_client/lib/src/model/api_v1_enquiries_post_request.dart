//
// AUTO-GENERATED FILE, DO NOT MODIFY!
//

// ignore_for_file: unused_element
import 'package:json_annotation/json_annotation.dart';

part 'api_v1_enquiries_post_request.g.dart';


@JsonSerializable(
  checked: true,
  createToJson: true,
  disallowUnrecognizedKeys: false,
  explicitToJson: true,
)
class ApiV1EnquiriesPostRequest {
  /// Returns a new [ApiV1EnquiriesPostRequest] instance.
  ApiV1EnquiriesPostRequest({

    required  this.name,

    required  this.phone,

     this.email,

    required  this.preferredSharing,

     this.message,

     this.source_,

     this.notes,
  });

  @JsonKey(
    
    name: r'name',
    required: true,
    includeIfNull: false,
  )


  final String name;



  @JsonKey(
    
    name: r'phone',
    required: true,
    includeIfNull: false,
  )


  final String phone;



  @JsonKey(
    
    name: r'email',
    required: false,
    includeIfNull: false,
  )


  final String? email;



  @JsonKey(
    
    name: r'preferredSharing',
    required: true,
    includeIfNull: false,
  )


  final ApiV1EnquiriesPostRequestPreferredSharingEnum preferredSharing;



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


  final ApiV1EnquiriesPostRequestSource_Enum? source_;



  @JsonKey(
    
    name: r'notes',
    required: false,
    includeIfNull: false,
  )


  final String? notes;





    @override
    bool operator ==(Object other) => identical(this, other) || other is ApiV1EnquiriesPostRequest &&
      other.name == name &&
      other.phone == phone &&
      other.email == email &&
      other.preferredSharing == preferredSharing &&
      other.message == message &&
      other.source_ == source_ &&
      other.notes == notes;

    @override
    int get hashCode =>
        name.hashCode +
        phone.hashCode +
        email.hashCode +
        preferredSharing.hashCode +
        message.hashCode +
        source_.hashCode +
        notes.hashCode;

  factory ApiV1EnquiriesPostRequest.fromJson(Map<String, dynamic> json) => _$ApiV1EnquiriesPostRequestFromJson(json);

  Map<String, dynamic> toJson() => _$ApiV1EnquiriesPostRequestToJson(this);

  @override
  String toString() {
    return toJson().toString();
  }

}


enum ApiV1EnquiriesPostRequestPreferredSharingEnum {
@JsonValue(r'2')
n2(r'2'),
@JsonValue(r'3')
n3(r'3'),
@JsonValue(r'4')
n4(r'4'),
@JsonValue(r'single')
single(r'single');

const ApiV1EnquiriesPostRequestPreferredSharingEnum(this.value);

final String value;

@override
String toString() => value;
}



enum ApiV1EnquiriesPostRequestSource_Enum {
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

const ApiV1EnquiriesPostRequestSource_Enum(this.value);

final String value;

@override
String toString() => value;
}


