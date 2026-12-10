// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'api_v1_app_config_put_request_theme_fonts.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

ApiV1AppConfigPutRequestThemeFonts _$ApiV1AppConfigPutRequestThemeFontsFromJson(
  Map<String, dynamic> json,
) => $checkedCreate('ApiV1AppConfigPutRequestThemeFonts', json, (
  $checkedConvert,
) {
  final val = ApiV1AppConfigPutRequestThemeFonts(
    display: $checkedConvert('display', (v) => v as String?),
    body: $checkedConvert('body', (v) => v as String?),
    mono: $checkedConvert('mono', (v) => v as String?),
  );
  return val;
});

Map<String, dynamic> _$ApiV1AppConfigPutRequestThemeFontsToJson(
  ApiV1AppConfigPutRequestThemeFonts instance,
) => <String, dynamic>{
  'display': ?instance.display,
  'body': ?instance.body,
  'mono': ?instance.mono,
};
