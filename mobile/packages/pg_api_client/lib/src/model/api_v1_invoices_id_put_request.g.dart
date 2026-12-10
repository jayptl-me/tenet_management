// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'api_v1_invoices_id_put_request.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

ApiV1InvoicesIdPutRequest _$ApiV1InvoicesIdPutRequestFromJson(
  Map<String, dynamic> json,
) => $checkedCreate('ApiV1InvoicesIdPutRequest', json, ($checkedConvert) {
  final val = ApiV1InvoicesIdPutRequest(
    month: $checkedConvert('month', (v) => v as String?),
    tenantId: $checkedConvert('tenantId', (v) => v as String?),
    rentAmount: $checkedConvert('rentAmount', (v) => v as num?),
    electricityAmount: $checkedConvert('electricityAmount', (v) => v as num?),
    otherCharges: $checkedConvert('otherCharges', (v) => v as num?),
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
    status: $checkedConvert(
      'status',
      (v) =>
          $enumDecodeNullable(_$ApiV1InvoicesIdPutRequestStatusEnumEnumMap, v),
    ),
    dueDate: $checkedConvert('dueDate', (v) => v as String?),
  );
  return val;
});

Map<String, dynamic> _$ApiV1InvoicesIdPutRequestToJson(
  ApiV1InvoicesIdPutRequest instance,
) => <String, dynamic>{
  'month': ?instance.month,
  'tenantId': ?instance.tenantId,
  'rentAmount': ?instance.rentAmount,
  'electricityAmount': ?instance.electricityAmount,
  'otherCharges': ?instance.otherCharges,
  'lineItems': ?instance.lineItems?.map((e) => e.toJson()).toList(),
  'status': ?_$ApiV1InvoicesIdPutRequestStatusEnumEnumMap[instance.status],
  'dueDate': ?instance.dueDate,
};

const _$ApiV1InvoicesIdPutRequestStatusEnumEnumMap = {
  ApiV1InvoicesIdPutRequestStatusEnum.draft: 'draft',
  ApiV1InvoicesIdPutRequestStatusEnum.sent: 'sent',
  ApiV1InvoicesIdPutRequestStatusEnum.overdue: 'overdue',
  ApiV1InvoicesIdPutRequestStatusEnum.cancelled: 'cancelled',
};
