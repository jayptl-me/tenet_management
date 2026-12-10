//
// AUTO-GENERATED FILE, DO NOT MODIFY!
//

// ignore_for_file: unused_element
import 'package:pg_api_client/src/model/api_v1_app_config_put_request_theme_fonts.dart';
import 'package:json_annotation/json_annotation.dart';

part 'api_v1_app_config_put_request_theme.g.dart';


@JsonSerializable(
  checked: true,
  createToJson: true,
  disallowUnrecognizedKeys: false,
  explicitToJson: true,
)
class ApiV1AppConfigPutRequestTheme {
  /// Returns a new [ApiV1AppConfigPutRequestTheme] instance.
  ApiV1AppConfigPutRequestTheme({

     this.preset,

     this.mode,

     this.brandColor,

     this.customTokens,

     this.fonts,
  });

  @JsonKey(
    
    name: r'preset',
    required: false,
    includeIfNull: false,
  )


  final ApiV1AppConfigPutRequestThemePresetEnum? preset;



  @JsonKey(
    
    name: r'mode',
    required: false,
    includeIfNull: false,
  )


  final ApiV1AppConfigPutRequestThemeModeEnum? mode;



  @JsonKey(
    
    name: r'brandColor',
    required: false,
    includeIfNull: false,
  )


  final String? brandColor;



  @JsonKey(
    
    name: r'customTokens',
    required: false,
    includeIfNull: false,
  )


  final Map<String, String>? customTokens;



  @JsonKey(
    
    name: r'fonts',
    required: false,
    includeIfNull: false,
  )


  final ApiV1AppConfigPutRequestThemeFonts? fonts;





    @override
    bool operator ==(Object other) => identical(this, other) || other is ApiV1AppConfigPutRequestTheme &&
      other.preset == preset &&
      other.mode == mode &&
      other.brandColor == brandColor &&
      other.customTokens == customTokens &&
      other.fonts == fonts;

    @override
    int get hashCode =>
        preset.hashCode +
        mode.hashCode +
        brandColor.hashCode +
        customTokens.hashCode +
        fonts.hashCode;

  factory ApiV1AppConfigPutRequestTheme.fromJson(Map<String, dynamic> json) => _$ApiV1AppConfigPutRequestThemeFromJson(json);

  Map<String, dynamic> toJson() => _$ApiV1AppConfigPutRequestThemeToJson(this);

  @override
  String toString() {
    return toJson().toString();
  }

}


enum ApiV1AppConfigPutRequestThemePresetEnum {
@JsonValue(r'brutalist')
brutalist(r'brutalist'),
@JsonValue(r'neumorphic')
neumorphic(r'neumorphic'),
@JsonValue(r'soft-ui')
softUi(r'soft-ui'),
@JsonValue(r'saas')
saas(r'saas'),
@JsonValue(r'custom')
custom(r'custom');

const ApiV1AppConfigPutRequestThemePresetEnum(this.value);

final String value;

@override
String toString() => value;
}



enum ApiV1AppConfigPutRequestThemeModeEnum {
@JsonValue(r'light')
light(r'light'),
@JsonValue(r'dark')
dark(r'dark');

const ApiV1AppConfigPutRequestThemeModeEnum(this.value);

final String value;

@override
String toString() => value;
}


