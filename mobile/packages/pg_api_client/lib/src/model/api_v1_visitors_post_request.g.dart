// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'api_v1_visitors_post_request.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

ApiV1VisitorsPostRequest _$ApiV1VisitorsPostRequestFromJson(
  Map<String, dynamic> json,
) => $checkedCreate('ApiV1VisitorsPostRequest', json, ($checkedConvert) {
  $checkKeys(
    json,
    requiredKeys: const [
      'visitorName',
      'visitorPhone',
      'purpose',
      'expectedArrival',
    ],
  );
  final val = ApiV1VisitorsPostRequest(
    tenantId: $checkedConvert('tenantId', (v) => v as String?),
    visitorName: $checkedConvert('visitorName', (v) => v as String),
    visitorPhone: $checkedConvert('visitorPhone', (v) => v as String),
    purpose: $checkedConvert('purpose', (v) => v as String),
    expectedArrival: $checkedConvert('expectedArrival', (v) => v as String),
  );
  return val;
});

Map<String, dynamic> _$ApiV1VisitorsPostRequestToJson(
  ApiV1VisitorsPostRequest instance,
) => <String, dynamic>{
  'tenantId': ?instance.tenantId,
  'visitorName': instance.visitorName,
  'visitorPhone': instance.visitorPhone,
  'purpose': instance.purpose,
  'expectedArrival': instance.expectedArrival,
};
