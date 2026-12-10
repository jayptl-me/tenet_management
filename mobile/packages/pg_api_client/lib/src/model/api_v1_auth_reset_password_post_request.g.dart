// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'api_v1_auth_reset_password_post_request.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

ApiV1AuthResetPasswordPostRequest _$ApiV1AuthResetPasswordPostRequestFromJson(
  Map<String, dynamic> json,
) => $checkedCreate('ApiV1AuthResetPasswordPostRequest', json, (
  $checkedConvert,
) {
  $checkKeys(json, requiredKeys: const ['token', 'password']);
  final val = ApiV1AuthResetPasswordPostRequest(
    token: $checkedConvert('token', (v) => v as String),
    password: $checkedConvert('password', (v) => v as String),
  );
  return val;
});

Map<String, dynamic> _$ApiV1AuthResetPasswordPostRequestToJson(
  ApiV1AuthResetPasswordPostRequest instance,
) => <String, dynamic>{'token': instance.token, 'password': instance.password};
