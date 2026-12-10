// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'api_v1_payments_id_verify_post_request.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

ApiV1PaymentsIdVerifyPostRequest _$ApiV1PaymentsIdVerifyPostRequestFromJson(
  Map<String, dynamic> json,
) =>
    $checkedCreate('ApiV1PaymentsIdVerifyPostRequest', json, ($checkedConvert) {
      $checkKeys(json, requiredKeys: const ['approved']);
      final val = ApiV1PaymentsIdVerifyPostRequest(
        approved: $checkedConvert('approved', (v) => v as bool),
        notes: $checkedConvert('notes', (v) => v as String?),
      );
      return val;
    });

Map<String, dynamic> _$ApiV1PaymentsIdVerifyPostRequestToJson(
  ApiV1PaymentsIdVerifyPostRequest instance,
) => <String, dynamic>{'approved': instance.approved, 'notes': ?instance.notes};
