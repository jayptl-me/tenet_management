// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'api_v1_payments_verify_utr_payment_id_post_request.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

ApiV1PaymentsVerifyUtrPaymentIdPostRequest
_$ApiV1PaymentsVerifyUtrPaymentIdPostRequestFromJson(
  Map<String, dynamic> json,
) => $checkedCreate('ApiV1PaymentsVerifyUtrPaymentIdPostRequest', json, (
  $checkedConvert,
) {
  $checkKeys(json, requiredKeys: const ['status']);
  final val = ApiV1PaymentsVerifyUtrPaymentIdPostRequest(
    status: $checkedConvert(
      'status',
      (v) => $enumDecode(
        _$ApiV1PaymentsVerifyUtrPaymentIdPostRequestStatusEnumEnumMap,
        v,
      ),
    ),
    notes: $checkedConvert('notes', (v) => v as String?),
  );
  return val;
});

Map<String, dynamic> _$ApiV1PaymentsVerifyUtrPaymentIdPostRequestToJson(
  ApiV1PaymentsVerifyUtrPaymentIdPostRequest instance,
) => <String, dynamic>{
  'status':
      _$ApiV1PaymentsVerifyUtrPaymentIdPostRequestStatusEnumEnumMap[instance
          .status]!,
  'notes': ?instance.notes,
};

const _$ApiV1PaymentsVerifyUtrPaymentIdPostRequestStatusEnumEnumMap = {
  ApiV1PaymentsVerifyUtrPaymentIdPostRequestStatusEnum.paid: 'paid',
  ApiV1PaymentsVerifyUtrPaymentIdPostRequestStatusEnum.rejected: 'rejected',
};
