// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'api_v1_tenants_post_request_emergency_contact.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

ApiV1TenantsPostRequestEmergencyContact
_$ApiV1TenantsPostRequestEmergencyContactFromJson(Map<String, dynamic> json) =>
    $checkedCreate('ApiV1TenantsPostRequestEmergencyContact', json, (
      $checkedConvert,
    ) {
      $checkKeys(json, requiredKeys: const ['name', 'phone', 'relation']);
      final val = ApiV1TenantsPostRequestEmergencyContact(
        name: $checkedConvert('name', (v) => v as String),
        phone: $checkedConvert('phone', (v) => v as String),
        relation: $checkedConvert('relation', (v) => v as String),
      );
      return val;
    });

Map<String, dynamic> _$ApiV1TenantsPostRequestEmergencyContactToJson(
  ApiV1TenantsPostRequestEmergencyContact instance,
) => <String, dynamic>{
  'name': instance.name,
  'phone': instance.phone,
  'relation': instance.relation,
};
