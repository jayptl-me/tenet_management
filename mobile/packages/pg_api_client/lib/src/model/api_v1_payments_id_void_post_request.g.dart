// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'api_v1_payments_id_void_post_request.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

ApiV1PaymentsIdVoidPostRequest _$ApiV1PaymentsIdVoidPostRequestFromJson(
  Map<String, dynamic> json,
) => $checkedCreate('ApiV1PaymentsIdVoidPostRequest', json, ($checkedConvert) {
  final val = ApiV1PaymentsIdVoidPostRequest(
    notes: $checkedConvert('notes', (v) => v as String?),
  );
  return val;
});

Map<String, dynamic> _$ApiV1PaymentsIdVoidPostRequestToJson(
  ApiV1PaymentsIdVoidPostRequest instance,
) => <String, dynamic>{'notes': ?instance.notes};
