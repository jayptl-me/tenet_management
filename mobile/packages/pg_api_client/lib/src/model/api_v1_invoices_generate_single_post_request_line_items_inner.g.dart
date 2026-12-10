// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'api_v1_invoices_generate_single_post_request_line_items_inner.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

ApiV1InvoicesGenerateSinglePostRequestLineItemsInner
_$ApiV1InvoicesGenerateSinglePostRequestLineItemsInnerFromJson(
  Map<String, dynamic> json,
) => $checkedCreate(
  'ApiV1InvoicesGenerateSinglePostRequestLineItemsInner',
  json,
  ($checkedConvert) {
    $checkKeys(json, requiredKeys: const ['description', 'amount']);
    final val = ApiV1InvoicesGenerateSinglePostRequestLineItemsInner(
      description: $checkedConvert('description', (v) => v as String),
      amount: $checkedConvert('amount', (v) => v as num),
    );
    return val;
  },
);

Map<String, dynamic>
_$ApiV1InvoicesGenerateSinglePostRequestLineItemsInnerToJson(
  ApiV1InvoicesGenerateSinglePostRequestLineItemsInner instance,
) => <String, dynamic>{
  'description': instance.description,
  'amount': instance.amount,
};
