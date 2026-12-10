// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'api_v1_enquiries_id_put_request.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

ApiV1EnquiriesIdPutRequest _$ApiV1EnquiriesIdPutRequestFromJson(
  Map<String, dynamic> json,
) => $checkedCreate('ApiV1EnquiriesIdPutRequest', json, ($checkedConvert) {
  final val = ApiV1EnquiriesIdPutRequest(
    name: $checkedConvert('name', (v) => v as String?),
    phone: $checkedConvert('phone', (v) => v as String?),
    email: $checkedConvert('email', (v) => v as String?),
    message: $checkedConvert('message', (v) => v as String?),
    source_: $checkedConvert(
      'source',
      (v) => $enumDecodeNullable(
        _$ApiV1EnquiriesIdPutRequestSource_EnumEnumMap,
        v,
      ),
    ),
    status: $checkedConvert(
      'status',
      (v) =>
          $enumDecodeNullable(_$ApiV1EnquiriesIdPutRequestStatusEnumEnumMap, v),
    ),
    notes: $checkedConvert('notes', (v) => v as String?),
    preferredSharing: $checkedConvert(
      'preferredSharing',
      (v) => $enumDecodeNullable(
        _$ApiV1EnquiriesIdPutRequestPreferredSharingEnumEnumMap,
        v,
      ),
    ),
  );
  return val;
}, fieldKeyMap: const {'source_': 'source'});

Map<String, dynamic> _$ApiV1EnquiriesIdPutRequestToJson(
  ApiV1EnquiriesIdPutRequest instance,
) => <String, dynamic>{
  'name': ?instance.name,
  'phone': ?instance.phone,
  'email': ?instance.email,
  'message': ?instance.message,
  'source': ?_$ApiV1EnquiriesIdPutRequestSource_EnumEnumMap[instance.source_],
  'status': ?_$ApiV1EnquiriesIdPutRequestStatusEnumEnumMap[instance.status],
  'notes': ?instance.notes,
  'preferredSharing':
      ?_$ApiV1EnquiriesIdPutRequestPreferredSharingEnumEnumMap[instance
          .preferredSharing],
};

const _$ApiV1EnquiriesIdPutRequestSource_EnumEnumMap = {
  ApiV1EnquiriesIdPutRequestSource_Enum.landingPage: 'landing_page',
  ApiV1EnquiriesIdPutRequestSource_Enum.referral: 'referral',
  ApiV1EnquiriesIdPutRequestSource_Enum.walkIn: 'walk_in',
  ApiV1EnquiriesIdPutRequestSource_Enum.phoneCall: 'phone_call',
  ApiV1EnquiriesIdPutRequestSource_Enum.other: 'other',
};

const _$ApiV1EnquiriesIdPutRequestStatusEnumEnumMap = {
  ApiV1EnquiriesIdPutRequestStatusEnum.new_: 'new',
  ApiV1EnquiriesIdPutRequestStatusEnum.contacted: 'contacted',
  ApiV1EnquiriesIdPutRequestStatusEnum.converted: 'converted',
  ApiV1EnquiriesIdPutRequestStatusEnum.lost: 'lost',
};

const _$ApiV1EnquiriesIdPutRequestPreferredSharingEnumEnumMap = {
  ApiV1EnquiriesIdPutRequestPreferredSharingEnum.n2: '2',
  ApiV1EnquiriesIdPutRequestPreferredSharingEnum.n3: '3',
  ApiV1EnquiriesIdPutRequestPreferredSharingEnum.n4: '4',
  ApiV1EnquiriesIdPutRequestPreferredSharingEnum.single: 'single',
};
