// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'api_v1_auth_refresh_post_request.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

ApiV1AuthRefreshPostRequest _$ApiV1AuthRefreshPostRequestFromJson(
  Map<String, dynamic> json,
) => $checkedCreate('ApiV1AuthRefreshPostRequest', json, ($checkedConvert) {
  $checkKeys(json, requiredKeys: const ['refreshToken']);
  final val = ApiV1AuthRefreshPostRequest(
    refreshToken: $checkedConvert('refreshToken', (v) => v as String),
  );
  return val;
});

Map<String, dynamic> _$ApiV1AuthRefreshPostRequestToJson(
  ApiV1AuthRefreshPostRequest instance,
) => <String, dynamic>{'refreshToken': instance.refreshToken};
