//
// AUTO-GENERATED FILE, DO NOT MODIFY!
//

// ignore_for_file: unused_element
import 'package:pg_api_client/src/model/api_v1_tenants_post_request_emergency_contact.dart';
import 'package:pg_api_client/src/model/api_v1_tenants_id_put_request_user.dart';
import 'package:pg_api_client/src/model/api_v1_tenants_post_request_verification_profile.dart';
import 'package:json_annotation/json_annotation.dart';

part 'api_v1_tenants_id_put_request.g.dart';


@JsonSerializable(
  checked: true,
  createToJson: true,
  disallowUnrecognizedKeys: false,
  explicitToJson: true,
)
class ApiV1TenantsIdPutRequest {
  /// Returns a new [ApiV1TenantsIdPutRequest] instance.
  ApiV1TenantsIdPutRequest({

     this.monthlyRent,

     this.depositPaid,

     this.bedId,

     this.roomId,

     this.moveInDate,

     this.emergencyContact,

     this.verificationProfile,

     this.user,
  });

          // minimum: 1000
          // maximum: 50000
  @JsonKey(
    
    name: r'monthlyRent',
    required: false,
    includeIfNull: false,
  )


  final num? monthlyRent;



          // minimum: 0
  @JsonKey(
    
    name: r'depositPaid',
    required: false,
    includeIfNull: false,
  )


  final num? depositPaid;



  @JsonKey(
    
    name: r'bedId',
    required: false,
    includeIfNull: false,
  )


  final ApiV1TenantsIdPutRequestBedIdEnum? bedId;



  @JsonKey(
    
    name: r'roomId',
    required: false,
    includeIfNull: false,
  )


  final String? roomId;



  @JsonKey(
    
    name: r'moveInDate',
    required: false,
    includeIfNull: false,
  )


  final String? moveInDate;



  @JsonKey(
    
    name: r'emergencyContact',
    required: false,
    includeIfNull: false,
  )


  final ApiV1TenantsPostRequestEmergencyContact? emergencyContact;



  @JsonKey(
    
    name: r'verificationProfile',
    required: false,
    includeIfNull: false,
  )


  final ApiV1TenantsPostRequestVerificationProfile? verificationProfile;



  @JsonKey(
    
    name: r'user',
    required: false,
    includeIfNull: false,
  )


  final ApiV1TenantsIdPutRequestUser? user;





    @override
    bool operator ==(Object other) => identical(this, other) || other is ApiV1TenantsIdPutRequest &&
      other.monthlyRent == monthlyRent &&
      other.depositPaid == depositPaid &&
      other.bedId == bedId &&
      other.roomId == roomId &&
      other.moveInDate == moveInDate &&
      other.emergencyContact == emergencyContact &&
      other.verificationProfile == verificationProfile &&
      other.user == user;

    @override
    int get hashCode =>
        monthlyRent.hashCode +
        depositPaid.hashCode +
        bedId.hashCode +
        roomId.hashCode +
        moveInDate.hashCode +
        emergencyContact.hashCode +
        verificationProfile.hashCode +
        user.hashCode;

  factory ApiV1TenantsIdPutRequest.fromJson(Map<String, dynamic> json) => _$ApiV1TenantsIdPutRequestFromJson(json);

  Map<String, dynamic> toJson() => _$ApiV1TenantsIdPutRequestToJson(this);

  @override
  String toString() {
    return toJson().toString();
  }

}


enum ApiV1TenantsIdPutRequestBedIdEnum {
@JsonValue(r'A')
A(r'A'),
@JsonValue(r'B')
B(r'B'),
@JsonValue(r'C')
C(r'C'),
@JsonValue(r'D')
D(r'D');

const ApiV1TenantsIdPutRequestBedIdEnum(this.value);

final String value;

@override
String toString() => value;
}


