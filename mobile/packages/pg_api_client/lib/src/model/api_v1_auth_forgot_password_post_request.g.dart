// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'api_v1_auth_forgot_password_post_request.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

ApiV1AuthForgotPasswordPostRequest _$ApiV1AuthForgotPasswordPostRequestFromJson(
  Map<String, dynamic> json,
) => $checkedCreate('ApiV1AuthForgotPasswordPostRequest', json, (
  $checkedConvert,
) {
  $checkKeys(json, requiredKeys: const ['email']);
  final val = ApiV1AuthForgotPasswordPostRequest(
    email: $checkedConvert('email', (v) => v as String),
  );
  return val;
});

Map<String, dynamic> _$ApiV1AuthForgotPasswordPostRequestToJson(
  ApiV1AuthForgotPasswordPostRequest instance,
) => <String, dynamic>{'email': instance.email};
