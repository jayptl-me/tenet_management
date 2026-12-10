// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'api_v1_tenants_post_request_verification_profile.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

ApiV1TenantsPostRequestVerificationProfile
_$ApiV1TenantsPostRequestVerificationProfileFromJson(
  Map<String, dynamic> json,
) => $checkedCreate('ApiV1TenantsPostRequestVerificationProfile', json, (
  $checkedConvert,
) {
  final val = ApiV1TenantsPostRequestVerificationProfile(
    fatherOrSpouseName: $checkedConvert(
      'fatherOrSpouseName',
      (v) => v as String?,
    ),
    dob: $checkedConvert('dob', (v) => v as String?),
    gender: $checkedConvert(
      'gender',
      (v) => $enumDecodeNullable(
        _$ApiV1TenantsPostRequestVerificationProfileGenderEnumEnumMap,
        v,
      ),
    ),
    bloodGroup: $checkedConvert('bloodGroup', (v) => v as String?),
    identificationMark: $checkedConvert(
      'identificationMark',
      (v) => v as String?,
    ),
    permanentAddress: $checkedConvert(
      'permanentAddress',
      (v) => v == null
          ? null
          : ApiV1TenantsPostRequestVerificationProfilePermanentAddress.fromJson(
              v as Map<String, dynamic>,
            ),
    ),
    occupation: $checkedConvert(
      'occupation',
      (v) => v == null
          ? null
          : ApiV1TenantsPostRequestVerificationProfileOccupation.fromJson(
              v as Map<String, dynamic>,
            ),
    ),
    localReferences: $checkedConvert(
      'localReferences',
      (v) => (v as List<dynamic>?)
          ?.map(
            (e) =>
                ApiV1TenantsPostRequestVerificationProfileLocalReferencesInner.fromJson(
                  e as Map<String, dynamic>,
                ),
          )
          .toList(),
    ),
    stayPurpose: $checkedConvert('stayPurpose', (v) => v as String?),
  );
  return val;
});

Map<String, dynamic> _$ApiV1TenantsPostRequestVerificationProfileToJson(
  ApiV1TenantsPostRequestVerificationProfile instance,
) => <String, dynamic>{
  'fatherOrSpouseName': ?instance.fatherOrSpouseName,
  'dob': ?instance.dob,
  'gender':
      ?_$ApiV1TenantsPostRequestVerificationProfileGenderEnumEnumMap[instance
          .gender],
  'bloodGroup': ?instance.bloodGroup,
  'identificationMark': ?instance.identificationMark,
  'permanentAddress': ?instance.permanentAddress?.toJson(),
  'occupation': ?instance.occupation?.toJson(),
  'localReferences': ?instance.localReferences?.map((e) => e.toJson()).toList(),
  'stayPurpose': ?instance.stayPurpose,
};

const _$ApiV1TenantsPostRequestVerificationProfileGenderEnumEnumMap = {
  ApiV1TenantsPostRequestVerificationProfileGenderEnum.male: 'male',
  ApiV1TenantsPostRequestVerificationProfileGenderEnum.female: 'female',
  ApiV1TenantsPostRequestVerificationProfileGenderEnum.other: 'other',
};
