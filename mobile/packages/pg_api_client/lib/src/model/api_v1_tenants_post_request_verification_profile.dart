//
// AUTO-GENERATED FILE, DO NOT MODIFY!
//

// ignore_for_file: unused_element
import 'package:pg_api_client/src/model/api_v1_tenants_post_request_verification_profile_local_references_inner.dart';
import 'package:pg_api_client/src/model/api_v1_tenants_post_request_verification_profile_occupation.dart';
import 'package:pg_api_client/src/model/api_v1_tenants_post_request_verification_profile_permanent_address.dart';
import 'package:json_annotation/json_annotation.dart';

part 'api_v1_tenants_post_request_verification_profile.g.dart';


@JsonSerializable(
  checked: true,
  createToJson: true,
  disallowUnrecognizedKeys: false,
  explicitToJson: true,
)
class ApiV1TenantsPostRequestVerificationProfile {
  /// Returns a new [ApiV1TenantsPostRequestVerificationProfile] instance.
  ApiV1TenantsPostRequestVerificationProfile({

     this.fatherOrSpouseName,

     this.dob,

     this.gender,

     this.bloodGroup,

     this.identificationMark,

     this.permanentAddress,

     this.occupation,

     this.localReferences,

     this.stayPurpose,
  });

  @JsonKey(
    
    name: r'fatherOrSpouseName',
    required: false,
    includeIfNull: false,
  )


  final String? fatherOrSpouseName;



  @JsonKey(
    
    name: r'dob',
    required: false,
    includeIfNull: false,
  )


  final String? dob;



  @JsonKey(
    
    name: r'gender',
    required: false,
    includeIfNull: false,
  )


  final ApiV1TenantsPostRequestVerificationProfileGenderEnum? gender;



  @JsonKey(
    
    name: r'bloodGroup',
    required: false,
    includeIfNull: false,
  )


  final String? bloodGroup;



  @JsonKey(
    
    name: r'identificationMark',
    required: false,
    includeIfNull: false,
  )


  final String? identificationMark;



  @JsonKey(
    
    name: r'permanentAddress',
    required: false,
    includeIfNull: false,
  )


  final ApiV1TenantsPostRequestVerificationProfilePermanentAddress? permanentAddress;



  @JsonKey(
    
    name: r'occupation',
    required: false,
    includeIfNull: false,
  )


  final ApiV1TenantsPostRequestVerificationProfileOccupation? occupation;



  @JsonKey(
    
    name: r'localReferences',
    required: false,
    includeIfNull: false,
  )


  final List<ApiV1TenantsPostRequestVerificationProfileLocalReferencesInner>? localReferences;



  @JsonKey(
    
    name: r'stayPurpose',
    required: false,
    includeIfNull: false,
  )


  final String? stayPurpose;





    @override
    bool operator ==(Object other) => identical(this, other) || other is ApiV1TenantsPostRequestVerificationProfile &&
      other.fatherOrSpouseName == fatherOrSpouseName &&
      other.dob == dob &&
      other.gender == gender &&
      other.bloodGroup == bloodGroup &&
      other.identificationMark == identificationMark &&
      other.permanentAddress == permanentAddress &&
      other.occupation == occupation &&
      other.localReferences == localReferences &&
      other.stayPurpose == stayPurpose;

    @override
    int get hashCode =>
        fatherOrSpouseName.hashCode +
        dob.hashCode +
        gender.hashCode +
        bloodGroup.hashCode +
        identificationMark.hashCode +
        permanentAddress.hashCode +
        occupation.hashCode +
        localReferences.hashCode +
        stayPurpose.hashCode;

  factory ApiV1TenantsPostRequestVerificationProfile.fromJson(Map<String, dynamic> json) => _$ApiV1TenantsPostRequestVerificationProfileFromJson(json);

  Map<String, dynamic> toJson() => _$ApiV1TenantsPostRequestVerificationProfileToJson(this);

  @override
  String toString() {
    return toJson().toString();
  }

}


enum ApiV1TenantsPostRequestVerificationProfileGenderEnum {
@JsonValue(r'male')
male(r'male'),
@JsonValue(r'female')
female(r'female'),
@JsonValue(r'other')
other(r'other');

const ApiV1TenantsPostRequestVerificationProfileGenderEnum(this.value);

final String value;

@override
String toString() => value;
}


