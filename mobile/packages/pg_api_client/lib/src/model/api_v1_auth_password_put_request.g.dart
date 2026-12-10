// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'api_v1_auth_password_put_request.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

ApiV1AuthPasswordPutRequest _$ApiV1AuthPasswordPutRequestFromJson(
  Map<String, dynamic> json,
) => $checkedCreate('ApiV1AuthPasswordPutRequest', json, ($checkedConvert) {
  $checkKeys(json, requiredKeys: const ['currentPassword', 'newPassword']);
  final val = ApiV1AuthPasswordPutRequest(
    currentPassword: $checkedConvert('currentPassword', (v) => v as String),
    newPassword: $checkedConvert('newPassword', (v) => v as String),
  );
  return val;
});

Map<String, dynamic> _$ApiV1AuthPasswordPutRequestToJson(
  ApiV1AuthPasswordPutRequest instance,
) => <String, dynamic>{
  'currentPassword': instance.currentPassword,
  'newPassword': instance.newPassword,
};
