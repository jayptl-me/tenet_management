// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'api_v1_guardians_id_put_request.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

ApiV1GuardiansIdPutRequest _$ApiV1GuardiansIdPutRequestFromJson(
  Map<String, dynamic> json,
) => $checkedCreate('ApiV1GuardiansIdPutRequest', json, ($checkedConvert) {
  final val = ApiV1GuardiansIdPutRequest(
    name: $checkedConvert('name', (v) => v as String?),
    phone: $checkedConvert('phone', (v) => v as String?),
    email: $checkedConvert('email', (v) => v as String?),
    relation: $checkedConvert(
      'relation',
      (v) => $enumDecodeNullable(
        _$ApiV1GuardiansIdPutRequestRelationEnumEnumMap,
        v,
      ),
    ),
    isActive: $checkedConvert('isActive', (v) => v as bool?),
  );
  return val;
});

Map<String, dynamic> _$ApiV1GuardiansIdPutRequestToJson(
  ApiV1GuardiansIdPutRequest instance,
) => <String, dynamic>{
  'name': ?instance.name,
  'phone': ?instance.phone,
  'email': ?instance.email,
  'relation':
      ?_$ApiV1GuardiansIdPutRequestRelationEnumEnumMap[instance.relation],
  'isActive': ?instance.isActive,
};

const _$ApiV1GuardiansIdPutRequestRelationEnumEnumMap = {
  ApiV1GuardiansIdPutRequestRelationEnum.father: 'father',
  ApiV1GuardiansIdPutRequestRelationEnum.mother: 'mother',
  ApiV1GuardiansIdPutRequestRelationEnum.guardian: 'guardian',
  ApiV1GuardiansIdPutRequestRelationEnum.other: 'other',
};
