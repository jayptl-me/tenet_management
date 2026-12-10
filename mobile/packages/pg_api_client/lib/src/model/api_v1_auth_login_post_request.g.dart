// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'api_v1_auth_login_post_request.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

ApiV1AuthLoginPostRequest _$ApiV1AuthLoginPostRequestFromJson(
  Map<String, dynamic> json,
) => $checkedCreate('ApiV1AuthLoginPostRequest', json, ($checkedConvert) {
  $checkKeys(json, requiredKeys: const ['email', 'password']);
  final val = ApiV1AuthLoginPostRequest(
    email: $checkedConvert('email', (v) => v as String),
    password: $checkedConvert('password', (v) => v as String),
  );
  return val;
});

Map<String, dynamic> _$ApiV1AuthLoginPostRequestToJson(
  ApiV1AuthLoginPostRequest instance,
) => <String, dynamic>{'email': instance.email, 'password': instance.password};
