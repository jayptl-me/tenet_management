// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'api_v1_tenants_me_profile_patch_request.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

ApiV1TenantsMeProfilePatchRequest _$ApiV1TenantsMeProfilePatchRequestFromJson(
  Map<String, dynamic> json,
) => $checkedCreate('ApiV1TenantsMeProfilePatchRequest', json, (
  $checkedConvert,
) {
  final val = ApiV1TenantsMeProfilePatchRequest(
    phone: $checkedConvert('phone', (v) => v as String?),
    emergencyContact: $checkedConvert(
      'emergencyContact',
      (v) => v == null
          ? null
          : ApiV1TenantsPostRequestEmergencyContact.fromJson(
              v as Map<String, dynamic>,
            ),
    ),
  );
  return val;
});

Map<String, dynamic> _$ApiV1TenantsMeProfilePatchRequestToJson(
  ApiV1TenantsMeProfilePatchRequest instance,
) => <String, dynamic>{
  'phone': ?instance.phone,
  'emergencyContact': ?instance.emergencyContact?.toJson(),
};
