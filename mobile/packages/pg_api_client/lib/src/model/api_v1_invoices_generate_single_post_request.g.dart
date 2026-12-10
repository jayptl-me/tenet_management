// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'api_v1_invoices_generate_single_post_request.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

ApiV1InvoicesGenerateSinglePostRequest
_$ApiV1InvoicesGenerateSinglePostRequestFromJson(
  Map<String, dynamic> json,
) => $checkedCreate('ApiV1InvoicesGenerateSinglePostRequest', json, (
  $checkedConvert,
) {
  $checkKeys(json, requiredKeys: const ['tenantId', 'month']);
  final val = ApiV1InvoicesGenerateSinglePostRequest(
    tenantId: $checkedConvert('tenantId', (v) => v as String),
    month: $checkedConvert('month', (v) => v as String),
    lineItems: $checkedConvert(
      'lineItems',
      (v) => (v as List<dynamic>?)
          ?.map(
            (e) =>
                ApiV1InvoicesGenerateSinglePostRequestLineItemsInner.fromJson(
                  e as Map<String, dynamic>,
                ),
          )
          .toList(),
    ),
    dueDate: $checkedConvert('dueDate', (v) => v as String?),
  );
  return val;
});

Map<String, dynamic> _$ApiV1InvoicesGenerateSinglePostRequestToJson(
  ApiV1InvoicesGenerateSinglePostRequest instance,
) => <String, dynamic>{
  'tenantId': instance.tenantId,
  'month': instance.month,
  'lineItems': ?instance.lineItems?.map((e) => e.toJson()).toList(),
  'dueDate': ?instance.dueDate,
};
