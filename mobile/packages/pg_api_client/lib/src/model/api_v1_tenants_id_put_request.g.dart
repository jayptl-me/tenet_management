// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'api_v1_tenants_id_put_request.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

ApiV1TenantsIdPutRequest _$ApiV1TenantsIdPutRequestFromJson(
  Map<String, dynamic> json,
) => $checkedCreate('ApiV1TenantsIdPutRequest', json, ($checkedConvert) {
  final val = ApiV1TenantsIdPutRequest(
    monthlyRent: $checkedConvert('monthlyRent', (v) => v as num?),
    depositPaid: $checkedConvert('depositPaid', (v) => v as num?),
    bedId: $checkedConvert(
      'bedId',
      (v) => $enumDecodeNullable(_$ApiV1TenantsIdPutRequestBedIdEnumEnumMap, v),
    ),
    roomId: $checkedConvert('roomId', (v) => v as String?),
    moveInDate: $checkedConvert('moveInDate', (v) => v as String?),
    emergencyContact: $checkedConvert(
      'emergencyContact',
      (v) => v == null
          ? null
          : ApiV1TenantsPostRequestEmergencyContact.fromJson(
              v as Map<String, dynamic>,
            ),
    ),
    verificationProfile: $checkedConvert(
      'verificationProfile',
      (v) => v == null
          ? null
          : ApiV1TenantsPostRequestVerificationProfile.fromJson(
              v as Map<String, dynamic>,
            ),
    ),
    user: $checkedConvert(
      'user',
      (v) => v == null
          ? null
          : ApiV1TenantsIdPutRequestUser.fromJson(v as Map<String, dynamic>),
    ),
  );
  return val;
});

Map<String, dynamic> _$ApiV1TenantsIdPutRequestToJson(
  ApiV1TenantsIdPutRequest instance,
) => <String, dynamic>{
  'monthlyRent': ?instance.monthlyRent,
  'depositPaid': ?instance.depositPaid,
  'bedId': ?_$ApiV1TenantsIdPutRequestBedIdEnumEnumMap[instance.bedId],
  'roomId': ?instance.roomId,
  'moveInDate': ?instance.moveInDate,
  'emergencyContact': ?instance.emergencyContact?.toJson(),
  'verificationProfile': ?instance.verificationProfile?.toJson(),
  'user': ?instance.user?.toJson(),
};

const _$ApiV1TenantsIdPutRequestBedIdEnumEnumMap = {
  ApiV1TenantsIdPutRequestBedIdEnum.A: 'A',
  ApiV1TenantsIdPutRequestBedIdEnum.B: 'B',
  ApiV1TenantsIdPutRequestBedIdEnum.C: 'C',
  ApiV1TenantsIdPutRequestBedIdEnum.D: 'D',
};
