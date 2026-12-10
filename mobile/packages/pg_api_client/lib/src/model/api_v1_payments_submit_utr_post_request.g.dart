// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'api_v1_payments_submit_utr_post_request.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

ApiV1PaymentsSubmitUtrPostRequest _$ApiV1PaymentsSubmitUtrPostRequestFromJson(
  Map<String, dynamic> json,
) => $checkedCreate('ApiV1PaymentsSubmitUtrPostRequest', json, (
  $checkedConvert,
) {
  $checkKeys(json, requiredKeys: const ['invoiceId', 'utrNumber']);
  final val = ApiV1PaymentsSubmitUtrPostRequest(
    invoiceId: $checkedConvert('invoiceId', (v) => v as String),
    utrNumber: $checkedConvert('utrNumber', (v) => v as String),
    screenshotUrl: $checkedConvert('screenshotUrl', (v) => v as String?),
  );
  return val;
});

Map<String, dynamic> _$ApiV1PaymentsSubmitUtrPostRequestToJson(
  ApiV1PaymentsSubmitUtrPostRequest instance,
) => <String, dynamic>{
  'invoiceId': instance.invoiceId,
  'utrNumber': instance.utrNumber,
  'screenshotUrl': ?instance.screenshotUrl,
};
