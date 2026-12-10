// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'api_v1_tenants_post_request_verification_profile_local_references_inner.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

ApiV1TenantsPostRequestVerificationProfileLocalReferencesInner
_$ApiV1TenantsPostRequestVerificationProfileLocalReferencesInnerFromJson(
  Map<String, dynamic> json,
) => $checkedCreate(
  'ApiV1TenantsPostRequestVerificationProfileLocalReferencesInner',
  json,
  ($checkedConvert) {
    final val = ApiV1TenantsPostRequestVerificationProfileLocalReferencesInner(
      name: $checkedConvert('name', (v) => v as String?),
      phone: $checkedConvert('phone', (v) => v as String?),
      relation: $checkedConvert('relation', (v) => v as String?),
      address: $checkedConvert('address', (v) => v as String?),
    );
    return val;
  },
);

Map<String, dynamic>
_$ApiV1TenantsPostRequestVerificationProfileLocalReferencesInnerToJson(
  ApiV1TenantsPostRequestVerificationProfileLocalReferencesInner instance,
) => <String, dynamic>{
  'name': ?instance.name,
  'phone': ?instance.phone,
  'relation': ?instance.relation,
  'address': ?instance.address,
};
