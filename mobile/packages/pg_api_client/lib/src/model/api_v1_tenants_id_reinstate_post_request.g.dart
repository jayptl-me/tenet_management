// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'api_v1_tenants_id_reinstate_post_request.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

ApiV1TenantsIdReinstatePostRequest _$ApiV1TenantsIdReinstatePostRequestFromJson(
  Map<String, dynamic> json,
) => $checkedCreate('ApiV1TenantsIdReinstatePostRequest', json, (
  $checkedConvert,
) {
  final val = ApiV1TenantsIdReinstatePostRequest(
    roomId: $checkedConvert('roomId', (v) => v as String?),
    bedId: $checkedConvert(
      'bedId',
      (v) => $enumDecodeNullable(
        _$ApiV1TenantsIdReinstatePostRequestBedIdEnumEnumMap,
        v,
      ),
    ),
  );
  return val;
});

Map<String, dynamic> _$ApiV1TenantsIdReinstatePostRequestToJson(
  ApiV1TenantsIdReinstatePostRequest instance,
) => <String, dynamic>{
  'roomId': ?instance.roomId,
  'bedId':
      ?_$ApiV1TenantsIdReinstatePostRequestBedIdEnumEnumMap[instance.bedId],
};

const _$ApiV1TenantsIdReinstatePostRequestBedIdEnumEnumMap = {
  ApiV1TenantsIdReinstatePostRequestBedIdEnum.A: 'A',
  ApiV1TenantsIdReinstatePostRequestBedIdEnum.B: 'B',
  ApiV1TenantsIdReinstatePostRequestBedIdEnum.C: 'C',
  ApiV1TenantsIdReinstatePostRequestBedIdEnum.D: 'D',
};
