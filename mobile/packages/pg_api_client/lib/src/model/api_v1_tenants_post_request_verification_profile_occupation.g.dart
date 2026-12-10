// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'api_v1_tenants_post_request_verification_profile_occupation.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

ApiV1TenantsPostRequestVerificationProfileOccupation
_$ApiV1TenantsPostRequestVerificationProfileOccupationFromJson(
  Map<String, dynamic> json,
) => $checkedCreate(
  'ApiV1TenantsPostRequestVerificationProfileOccupation',
  json,
  ($checkedConvert) {
    final val = ApiV1TenantsPostRequestVerificationProfileOccupation(
      category: $checkedConvert(
        'category',
        (v) => $enumDecodeNullable(
          _$ApiV1TenantsPostRequestVerificationProfileOccupationCategoryEnumEnumMap,
          v,
        ),
      ),
      organizationName: $checkedConvert(
        'organizationName',
        (v) => v as String?,
      ),
      officeAddress: $checkedConvert('officeAddress', (v) => v as String?),
      idNumber: $checkedConvert('idNumber', (v) => v as String?),
      contactPhone: $checkedConvert('contactPhone', (v) => v as String?),
    );
    return val;
  },
);

Map<String, dynamic>
_$ApiV1TenantsPostRequestVerificationProfileOccupationToJson(
  ApiV1TenantsPostRequestVerificationProfileOccupation instance,
) => <String, dynamic>{
  'category':
      ?_$ApiV1TenantsPostRequestVerificationProfileOccupationCategoryEnumEnumMap[instance
          .category],
  'organizationName': ?instance.organizationName,
  'officeAddress': ?instance.officeAddress,
  'idNumber': ?instance.idNumber,
  'contactPhone': ?instance.contactPhone,
};

const _$ApiV1TenantsPostRequestVerificationProfileOccupationCategoryEnumEnumMap =
    {
      ApiV1TenantsPostRequestVerificationProfileOccupationCategoryEnum.salaried:
          'salaried',
      ApiV1TenantsPostRequestVerificationProfileOccupationCategoryEnum.student:
          'student',
      ApiV1TenantsPostRequestVerificationProfileOccupationCategoryEnum.business:
          'business',
      ApiV1TenantsPostRequestVerificationProfileOccupationCategoryEnum.other:
          'other',
    };
