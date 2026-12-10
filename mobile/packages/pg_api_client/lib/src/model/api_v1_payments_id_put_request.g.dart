// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'api_v1_payments_id_put_request.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

ApiV1PaymentsIdPutRequest _$ApiV1PaymentsIdPutRequestFromJson(
  Map<String, dynamic> json,
) => $checkedCreate('ApiV1PaymentsIdPutRequest', json, ($checkedConvert) {
  final val = ApiV1PaymentsIdPutRequest(
    amount: $checkedConvert('amount', (v) => v as num?),
    method: $checkedConvert(
      'method',
      (v) =>
          $enumDecodeNullable(_$ApiV1PaymentsIdPutRequestMethodEnumEnumMap, v),
    ),
    type: $checkedConvert(
      'type',
      (v) => $enumDecodeNullable(_$ApiV1PaymentsIdPutRequestTypeEnumEnumMap, v),
    ),
    status: $checkedConvert(
      'status',
      (v) =>
          $enumDecodeNullable(_$ApiV1PaymentsIdPutRequestStatusEnumEnumMap, v),
    ),
    notes: $checkedConvert('notes', (v) => v as String?),
  );
  return val;
});

Map<String, dynamic> _$ApiV1PaymentsIdPutRequestToJson(
  ApiV1PaymentsIdPutRequest instance,
) => <String, dynamic>{
  'amount': ?instance.amount,
  'method': ?_$ApiV1PaymentsIdPutRequestMethodEnumEnumMap[instance.method],
  'type': ?_$ApiV1PaymentsIdPutRequestTypeEnumEnumMap[instance.type],
  'status': ?_$ApiV1PaymentsIdPutRequestStatusEnumEnumMap[instance.status],
  'notes': ?instance.notes,
};

const _$ApiV1PaymentsIdPutRequestMethodEnumEnumMap = {
  ApiV1PaymentsIdPutRequestMethodEnum.upi: 'upi',
  ApiV1PaymentsIdPutRequestMethodEnum.cash: 'cash',
  ApiV1PaymentsIdPutRequestMethodEnum.bankTransfer: 'bank_transfer',
  ApiV1PaymentsIdPutRequestMethodEnum.other: 'other',
};

const _$ApiV1PaymentsIdPutRequestTypeEnumEnumMap = {
  ApiV1PaymentsIdPutRequestTypeEnum.rent: 'rent',
  ApiV1PaymentsIdPutRequestTypeEnum.electricity: 'electricity',
  ApiV1PaymentsIdPutRequestTypeEnum.deposit: 'deposit',
  ApiV1PaymentsIdPutRequestTypeEnum.laundry: 'laundry',
  ApiV1PaymentsIdPutRequestTypeEnum.other: 'other',
};

const _$ApiV1PaymentsIdPutRequestStatusEnumEnumMap = {
  ApiV1PaymentsIdPutRequestStatusEnum.pending: 'pending',
  ApiV1PaymentsIdPutRequestStatusEnum.pendingVerification:
      'pending_verification',
  ApiV1PaymentsIdPutRequestStatusEnum.overdue: 'overdue',
  ApiV1PaymentsIdPutRequestStatusEnum.cancelled: 'cancelled',
};
