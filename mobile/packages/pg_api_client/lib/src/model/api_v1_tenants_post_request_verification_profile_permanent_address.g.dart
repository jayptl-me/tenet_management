// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'api_v1_tenants_post_request_verification_profile_permanent_address.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

ApiV1TenantsPostRequestVerificationProfilePermanentAddress
_$ApiV1TenantsPostRequestVerificationProfilePermanentAddressFromJson(
  Map<String, dynamic> json,
) => $checkedCreate(
  'ApiV1TenantsPostRequestVerificationProfilePermanentAddress',
  json,
  ($checkedConvert) {
    final val = ApiV1TenantsPostRequestVerificationProfilePermanentAddress(
      street: $checkedConvert('street', (v) => v as String?),
      city: $checkedConvert('city', (v) => v as String?),
      district: $checkedConvert('district', (v) => v as String?),
      state: $checkedConvert('state', (v) => v as String?),
      pincode: $checkedConvert('pincode', (v) => v as String?),
      policeStation: $checkedConvert('policeStation', (v) => v as String?),
    );
    return val;
  },
);

Map<String, dynamic>
_$ApiV1TenantsPostRequestVerificationProfilePermanentAddressToJson(
  ApiV1TenantsPostRequestVerificationProfilePermanentAddress instance,
) => <String, dynamic>{
  'street': ?instance.street,
  'city': ?instance.city,
  'district': ?instance.district,
  'state': ?instance.state,
  'pincode': ?instance.pincode,
  'policeStation': ?instance.policeStation,
};
