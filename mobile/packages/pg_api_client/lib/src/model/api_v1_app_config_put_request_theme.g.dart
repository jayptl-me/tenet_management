// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'api_v1_app_config_put_request_theme.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

ApiV1AppConfigPutRequestTheme _$ApiV1AppConfigPutRequestThemeFromJson(
  Map<String, dynamic> json,
) => $checkedCreate('ApiV1AppConfigPutRequestTheme', json, ($checkedConvert) {
  final val = ApiV1AppConfigPutRequestTheme(
    preset: $checkedConvert(
      'preset',
      (v) => $enumDecodeNullable(
        _$ApiV1AppConfigPutRequestThemePresetEnumEnumMap,
        v,
      ),
    ),
    mode: $checkedConvert(
      'mode',
      (v) => $enumDecodeNullable(
        _$ApiV1AppConfigPutRequestThemeModeEnumEnumMap,
        v,
      ),
    ),
    brandColor: $checkedConvert('brandColor', (v) => v as String?),
    customTokens: $checkedConvert(
      'customTokens',
      (v) =>
          (v as Map<String, dynamic>?)?.map((k, e) => MapEntry(k, e as String)),
    ),
    fonts: $checkedConvert(
      'fonts',
      (v) => v == null
          ? null
          : ApiV1AppConfigPutRequestThemeFonts.fromJson(
              v as Map<String, dynamic>,
            ),
    ),
  );
  return val;
});

Map<String, dynamic> _$ApiV1AppConfigPutRequestThemeToJson(
  ApiV1AppConfigPutRequestTheme instance,
) => <String, dynamic>{
  'preset': ?_$ApiV1AppConfigPutRequestThemePresetEnumEnumMap[instance.preset],
  'mode': ?_$ApiV1AppConfigPutRequestThemeModeEnumEnumMap[instance.mode],
  'brandColor': ?instance.brandColor,
  'customTokens': ?instance.customTokens,
  'fonts': ?instance.fonts?.toJson(),
};

const _$ApiV1AppConfigPutRequestThemePresetEnumEnumMap = {
  ApiV1AppConfigPutRequestThemePresetEnum.brutalist: 'brutalist',
  ApiV1AppConfigPutRequestThemePresetEnum.neumorphic: 'neumorphic',
  ApiV1AppConfigPutRequestThemePresetEnum.softUi: 'soft-ui',
  ApiV1AppConfigPutRequestThemePresetEnum.saas: 'saas',
  ApiV1AppConfigPutRequestThemePresetEnum.custom: 'custom',
};

const _$ApiV1AppConfigPutRequestThemeModeEnumEnumMap = {
  ApiV1AppConfigPutRequestThemeModeEnum.light: 'light',
  ApiV1AppConfigPutRequestThemeModeEnum.dark: 'dark',
};
