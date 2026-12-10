// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'api_v1_payments_offline_post_request.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

ApiV1PaymentsOfflinePostRequest _$ApiV1PaymentsOfflinePostRequestFromJson(
  Map<String, dynamic> json,
) => $checkedCreate('ApiV1PaymentsOfflinePostRequest', json, ($checkedConvert) {
  $checkKeys(
    json,
    requiredKeys: const ['tenantId', 'invoiceId', 'amount', 'method', 'paidAt'],
  );
  final val = ApiV1PaymentsOfflinePostRequest(
    tenantId: $checkedConvert('tenantId', (v) => v as String),
    invoiceId: $checkedConvert('invoiceId', (v) => v as String),
    amount: $checkedConvert('amount', (v) => v as num),
    method: $checkedConvert(
      'method',
      (v) => $enumDecode(_$ApiV1PaymentsOfflinePostRequestMethodEnumEnumMap, v),
    ),
    type: $checkedConvert(
      'type',
      (v) => $enumDecodeNullable(
        _$ApiV1PaymentsOfflinePostRequestTypeEnumEnumMap,
        v,
      ),
    ),
    paidAt: $checkedConvert('paidAt', (v) => DateTime.parse(v as String)),
    notes: $checkedConvert('notes', (v) => v as String?),
  );
  return val;
});

Map<String, dynamic> _$ApiV1PaymentsOfflinePostRequestToJson(
  ApiV1PaymentsOfflinePostRequest instance,
) => <String, dynamic>{
  'tenantId': instance.tenantId,
  'invoiceId': instance.invoiceId,
  'amount': instance.amount,
  'method':
      _$ApiV1PaymentsOfflinePostRequestMethodEnumEnumMap[instance.method]!,
  'type': ?_$ApiV1PaymentsOfflinePostRequestTypeEnumEnumMap[instance.type],
  'paidAt': instance.paidAt.toIso8601String(),
  'notes': ?instance.notes,
};

const _$ApiV1PaymentsOfflinePostRequestMethodEnumEnumMap = {
  ApiV1PaymentsOfflinePostRequestMethodEnum.cash: 'cash',
  ApiV1PaymentsOfflinePostRequestMethodEnum.bankTransfer: 'bank_transfer',
  ApiV1PaymentsOfflinePostRequestMethodEnum.other: 'other',
  ApiV1PaymentsOfflinePostRequestMethodEnum.upi: 'upi',
};

const _$ApiV1PaymentsOfflinePostRequestTypeEnumEnumMap = {
  ApiV1PaymentsOfflinePostRequestTypeEnum.rent: 'rent',
  ApiV1PaymentsOfflinePostRequestTypeEnum.electricity: 'electricity',
  ApiV1PaymentsOfflinePostRequestTypeEnum.deposit: 'deposit',
  ApiV1PaymentsOfflinePostRequestTypeEnum.laundry: 'laundry',
  ApiV1PaymentsOfflinePostRequestTypeEnum.other: 'other',
};
