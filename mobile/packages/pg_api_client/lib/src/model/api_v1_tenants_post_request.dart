//
// AUTO-GENERATED FILE, DO NOT MODIFY!
//

// ignore_for_file: unused_element
import 'package:pg_api_client/src/model/api_v1_tenants_post_request_emergency_contact.dart';
import 'package:pg_api_client/src/model/api_v1_tenants_post_request_verification_profile.dart';
import 'package:json_annotation/json_annotation.dart';

part 'api_v1_tenants_post_request.g.dart';


@JsonSerializable(
  checked: true,
  createToJson: true,
  disallowUnrecognizedKeys: false,
  explicitToJson: true,
)
class ApiV1TenantsPostRequest {
  /// Returns a new [ApiV1TenantsPostRequest] instance.
  ApiV1TenantsPostRequest({

    required  this.name,

    required  this.email,

    required  this.phone,

    required  this.roomId,

    required  this.bedId,

    required  this.moveInDate,

    required  this.monthlyRent,

     this.depositPaid,

     this.emergencyContact,

     this.aadhaarUrl,

     this.photoUrl,

     this.enquiryId,

     this.verificationProfile,
  });

  @JsonKey(
    
    name: r'name',
    required: true,
    includeIfNull: false,
  )


  final String name;



  @JsonKey(
    
    name: r'email',
    required: true,
    includeIfNull: false,
  )


  final String email;



  @JsonKey(
    
    name: r'phone',
    required: true,
    includeIfNull: false,
  )


  final String phone;



  @JsonKey(
    
    name: r'roomId',
    required: true,
    includeIfNull: false,
  )


  final String roomId;



  @JsonKey(
    
    name: r'bedId',
    required: true,
    includeIfNull: false,
  )


  final String bedId;



  @JsonKey(
    
    name: r'moveInDate',
    required: true,
    includeIfNull: false,
  )


  final DateTime moveInDate;



          // minimum: 1000
          // maximum: 50000
  @JsonKey(
    
    name: r'monthlyRent',
    required: true,
    includeIfNull: false,
  )


  final num monthlyRent;



          // minimum: 0
  @JsonKey(
    
    name: r'depositPaid',
    required: false,
    includeIfNull: false,
  )


  final num? depositPaid;



  @JsonKey(
    
    name: r'emergencyContact',
    required: false,
    includeIfNull: false,
  )


  final ApiV1TenantsPostRequestEmergencyContact? emergencyContact;



  @JsonKey(
    
    name: r'aadhaarUrl',
    required: false,
    includeIfNull: false,
  )


  final String? aadhaarUrl;



  @JsonKey(
    
    name: r'photoUrl',
    required: false,
    includeIfNull: false,
  )


  final String? photoUrl;



  @JsonKey(
    
    name: r'enquiryId',
    required: false,
    includeIfNull: false,
  )


  final String? enquiryId;



  @JsonKey(
    
    name: r'verificationProfile',
    required: false,
    includeIfNull: false,
  )


  final ApiV1TenantsPostRequestVerificationProfile? verificationProfile;





    @override
    bool operator ==(Object other) => identical(this, other) || other is ApiV1TenantsPostRequest &&
      other.name == name &&
      other.email == email &&
      other.phone == phone &&
      other.roomId == roomId &&
      other.bedId == bedId &&
      other.moveInDate == moveInDate &&
      other.monthlyRent == monthlyRent &&
      other.depositPaid == depositPaid &&
      other.emergencyContact == emergencyContact &&
      other.aadhaarUrl == aadhaarUrl &&
      other.photoUrl == photoUrl &&
      other.enquiryId == enquiryId &&
      other.verificationProfile == verificationProfile;

    @override
    int get hashCode =>
        name.hashCode +
        email.hashCode +
        phone.hashCode +
        roomId.hashCode +
        bedId.hashCode +
        moveInDate.hashCode +
        monthlyRent.hashCode +
        depositPaid.hashCode +
        emergencyContact.hashCode +
        aadhaarUrl.hashCode +
        photoUrl.hashCode +
        enquiryId.hashCode +
        verificationProfile.hashCode;

  factory ApiV1TenantsPostRequest.fromJson(Map<String, dynamic> json) => _$ApiV1TenantsPostRequestFromJson(json);

  Map<String, dynamic> toJson() => _$ApiV1TenantsPostRequestToJson(this);

  @override
  String toString() {
    return toJson().toString();
  }

}

