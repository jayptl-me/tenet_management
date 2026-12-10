// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'api_v1_visitors_id_put_request.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

ApiV1VisitorsIdPutRequest _$ApiV1VisitorsIdPutRequestFromJson(
  Map<String, dynamic> json,
) => $checkedCreate('ApiV1VisitorsIdPutRequest', json, ($checkedConvert) {
  final val = ApiV1VisitorsIdPutRequest(
    visitorName: $checkedConvert('visitorName', (v) => v as String?),
    visitorPhone: $checkedConvert('visitorPhone', (v) => v as String?),
    purpose: $checkedConvert('purpose', (v) => v as String?),
    expectedArrival: $checkedConvert('expectedArrival', (v) => v as String?),
  );
  return val;
});

Map<String, dynamic> _$ApiV1VisitorsIdPutRequestToJson(
  ApiV1VisitorsIdPutRequest instance,
) => <String, dynamic>{
  'visitorName': ?instance.visitorName,
  'visitorPhone': ?instance.visitorPhone,
  'purpose': ?instance.purpose,
  'expectedArrival': ?instance.expectedArrival,
};
