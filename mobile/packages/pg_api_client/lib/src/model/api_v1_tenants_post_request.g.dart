// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'api_v1_tenants_post_request.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

ApiV1TenantsPostRequest _$ApiV1TenantsPostRequestFromJson(
  Map<String, dynamic> json,
) => $checkedCreate('ApiV1TenantsPostRequest', json, ($checkedConvert) {
  $checkKeys(
    json,
    requiredKeys: const [
      'name',
      'email',
      'phone',
      'roomId',
      'bedId',
      'moveInDate',
      'monthlyRent',
    ],
  );
  final val = ApiV1TenantsPostRequest(
    name: $checkedConvert('name', (v) => v as String),
    email: $checkedConvert('email', (v) => v as String),
    phone: $checkedConvert('phone', (v) => v as String),
    roomId: $checkedConvert('roomId', (v) => v as String),
    bedId: $checkedConvert('bedId', (v) => v as String),
    moveInDate: $checkedConvert(
      'moveInDate',
      (v) => DateTime.parse(v as String),
    ),
    monthlyRent: $checkedConvert('monthlyRent', (v) => v as num),
    depositPaid: $checkedConvert('depositPaid', (v) => v as num?),
    emergencyContact: $checkedConvert(
      'emergencyContact',
      (v) => v == null
          ? null
          : ApiV1TenantsPostRequestEmergencyContact.fromJson(
              v as Map<String, dynamic>,
            ),
    ),
    aadhaarUrl: $checkedConvert('aadhaarUrl', (v) => v as String?),
    photoUrl: $checkedConvert('photoUrl', (v) => v as String?),
    enquiryId: $checkedConvert('enquiryId', (v) => v as String?),
    verificationProfile: $checkedConvert(
      'verificationProfile',
      (v) => v == null
          ? null
          : ApiV1TenantsPostRequestVerificationProfile.fromJson(
              v as Map<String, dynamic>,
            ),
    ),
  );
  return val;
});

Map<String, dynamic> _$ApiV1TenantsPostRequestToJson(
  ApiV1TenantsPostRequest instance,
) => <String, dynamic>{
  'name': instance.name,
  'email': instance.email,
  'phone': instance.phone,
  'roomId': instance.roomId,
  'bedId': instance.bedId,
  'moveInDate': instance.moveInDate.toIso8601String(),
  'monthlyRent': instance.monthlyRent,
  'depositPaid': ?instance.depositPaid,
  'emergencyContact': ?instance.emergencyContact?.toJson(),
  'aadhaarUrl': ?instance.aadhaarUrl,
  'photoUrl': ?instance.photoUrl,
  'enquiryId': ?instance.enquiryId,
  'verificationProfile': ?instance.verificationProfile?.toJson(),
};
