// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'api_v1_guardians_post_request.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

ApiV1GuardiansPostRequest _$ApiV1GuardiansPostRequestFromJson(
  Map<String, dynamic> json,
) => $checkedCreate('ApiV1GuardiansPostRequest', json, ($checkedConvert) {
  $checkKeys(
    json,
    requiredKeys: const ['tenantId', 'name', 'phone', 'email', 'relation'],
  );
  final val = ApiV1GuardiansPostRequest(
    tenantId: $checkedConvert('tenantId', (v) => v as String),
    name: $checkedConvert('name', (v) => v as String),
    phone: $checkedConvert('phone', (v) => v as String),
    email: $checkedConvert('email', (v) => v as String),
    relation: $checkedConvert(
      'relation',
      (v) => $enumDecode(_$ApiV1GuardiansPostRequestRelationEnumEnumMap, v),
    ),
  );
  return val;
});

Map<String, dynamic> _$ApiV1GuardiansPostRequestToJson(
  ApiV1GuardiansPostRequest instance,
) => <String, dynamic>{
  'tenantId': instance.tenantId,
  'name': instance.name,
  'phone': instance.phone,
  'email': instance.email,
  'relation':
      _$ApiV1GuardiansPostRequestRelationEnumEnumMap[instance.relation]!,
};

const _$ApiV1GuardiansPostRequestRelationEnumEnumMap = {
  ApiV1GuardiansPostRequestRelationEnum.father: 'father',
  ApiV1GuardiansPostRequestRelationEnum.mother: 'mother',
  ApiV1GuardiansPostRequestRelationEnum.guardian: 'guardian',
  ApiV1GuardiansPostRequestRelationEnum.other: 'other',
};
