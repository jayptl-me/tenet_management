// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'api_v1_invoices_generate_bulk_post_request.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

ApiV1InvoicesGenerateBulkPostRequest
_$ApiV1InvoicesGenerateBulkPostRequestFromJson(Map<String, dynamic> json) =>
    $checkedCreate('ApiV1InvoicesGenerateBulkPostRequest', json, (
      $checkedConvert,
    ) {
      $checkKeys(json, requiredKeys: const ['month']);
      final val = ApiV1InvoicesGenerateBulkPostRequest(
        month: $checkedConvert('month', (v) => v as String),
      );
      return val;
    });

Map<String, dynamic> _$ApiV1InvoicesGenerateBulkPostRequestToJson(
  ApiV1InvoicesGenerateBulkPostRequest instance,
) => <String, dynamic>{'month': instance.month};
