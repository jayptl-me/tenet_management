// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'api_v1_enquiries_post_request.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

ApiV1EnquiriesPostRequest _$ApiV1EnquiriesPostRequestFromJson(
  Map<String, dynamic> json,
) => $checkedCreate('ApiV1EnquiriesPostRequest', json, ($checkedConvert) {
  $checkKeys(json, requiredKeys: const ['name', 'phone', 'preferredSharing']);
  final val = ApiV1EnquiriesPostRequest(
    name: $checkedConvert('name', (v) => v as String),
    phone: $checkedConvert('phone', (v) => v as String),
    email: $checkedConvert('email', (v) => v as String?),
    preferredSharing: $checkedConvert(
      'preferredSharing',
      (v) => $enumDecode(
        _$ApiV1EnquiriesPostRequestPreferredSharingEnumEnumMap,
        v,
      ),
    ),
    message: $checkedConvert('message', (v) => v as String?),
    source_: $checkedConvert(
      'source',
      (v) =>
          $enumDecodeNullable(_$ApiV1EnquiriesPostRequestSource_EnumEnumMap, v),
    ),
    notes: $checkedConvert('notes', (v) => v as String?),
  );
  return val;
}, fieldKeyMap: const {'source_': 'source'});

Map<String, dynamic> _$ApiV1EnquiriesPostRequestToJson(
  ApiV1EnquiriesPostRequest instance,
) => <String, dynamic>{
  'name': instance.name,
  'phone': instance.phone,
  'email': ?instance.email,
  'preferredSharing':
      _$ApiV1EnquiriesPostRequestPreferredSharingEnumEnumMap[instance
          .preferredSharing]!,
  'message': ?instance.message,
  'source': ?_$ApiV1EnquiriesPostRequestSource_EnumEnumMap[instance.source_],
  'notes': ?instance.notes,
};

const _$ApiV1EnquiriesPostRequestPreferredSharingEnumEnumMap = {
  ApiV1EnquiriesPostRequestPreferredSharingEnum.n2: '2',
  ApiV1EnquiriesPostRequestPreferredSharingEnum.n3: '3',
  ApiV1EnquiriesPostRequestPreferredSharingEnum.n4: '4',
  ApiV1EnquiriesPostRequestPreferredSharingEnum.single: 'single',
};

const _$ApiV1EnquiriesPostRequestSource_EnumEnumMap = {
  ApiV1EnquiriesPostRequestSource_Enum.landingPage: 'landing_page',
  ApiV1EnquiriesPostRequestSource_Enum.referral: 'referral',
  ApiV1EnquiriesPostRequestSource_Enum.walkIn: 'walk_in',
  ApiV1EnquiriesPostRequestSource_Enum.phoneCall: 'phone_call',
  ApiV1EnquiriesPostRequestSource_Enum.other: 'other',
};
