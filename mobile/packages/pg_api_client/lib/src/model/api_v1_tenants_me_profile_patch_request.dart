//
// AUTO-GENERATED FILE, DO NOT MODIFY!
//

// ignore_for_file: unused_element
import 'package:pg_api_client/src/model/api_v1_tenants_post_request_emergency_contact.dart';
import 'package:json_annotation/json_annotation.dart';

part 'api_v1_tenants_me_profile_patch_request.g.dart';


@JsonSerializable(
  checked: true,
  createToJson: true,
  disallowUnrecognizedKeys: false,
  explicitToJson: true,
)
class ApiV1TenantsMeProfilePatchRequest {
  /// Returns a new [ApiV1TenantsMeProfilePatchRequest] instance.
  ApiV1TenantsMeProfilePatchRequest({

     this.phone,

     this.emergencyContact,
  });

  @JsonKey(
    
    name: r'phone',
    required: false,
    includeIfNull: false,
  )


  final String? phone;



  @JsonKey(
    
    name: r'emergencyContact',
    required: false,
    includeIfNull: false,
  )


  final ApiV1TenantsPostRequestEmergencyContact? emergencyContact;





    @override
    bool operator ==(Object other) => identical(this, other) || other is ApiV1TenantsMeProfilePatchRequest &&
      other.phone == phone &&
      other.emergencyContact == emergencyContact;

    @override
    int get hashCode =>
        phone.hashCode +
        emergencyContact.hashCode;

  factory ApiV1TenantsMeProfilePatchRequest.fromJson(Map<String, dynamic> json) => _$ApiV1TenantsMeProfilePatchRequestFromJson(json);

  Map<String, dynamic> toJson() => _$ApiV1TenantsMeProfilePatchRequestToJson(this);

  @override
  String toString() {
    return toJson().toString();
  }

}

