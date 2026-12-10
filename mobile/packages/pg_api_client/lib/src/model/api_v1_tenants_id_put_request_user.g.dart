// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'api_v1_tenants_id_put_request_user.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

ApiV1TenantsIdPutRequestUser _$ApiV1TenantsIdPutRequestUserFromJson(
  Map<String, dynamic> json,
) => $checkedCreate('ApiV1TenantsIdPutRequestUser', json, ($checkedConvert) {
  final val = ApiV1TenantsIdPutRequestUser(
    name: $checkedConvert('name', (v) => v as String?),
    email: $checkedConvert('email', (v) => v as String?),
    phone: $checkedConvert('phone', (v) => v as String?),
  );
  return val;
});

Map<String, dynamic> _$ApiV1TenantsIdPutRequestUserToJson(
  ApiV1TenantsIdPutRequestUser instance,
) => <String, dynamic>{
  'name': ?instance.name,
  'email': ?instance.email,
  'phone': ?instance.phone,
};
