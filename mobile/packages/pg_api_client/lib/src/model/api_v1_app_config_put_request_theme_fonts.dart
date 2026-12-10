//
// AUTO-GENERATED FILE, DO NOT MODIFY!
//

// ignore_for_file: unused_element
import 'package:json_annotation/json_annotation.dart';

part 'api_v1_app_config_put_request_theme_fonts.g.dart';


@JsonSerializable(
  checked: true,
  createToJson: true,
  disallowUnrecognizedKeys: false,
  explicitToJson: true,
)
class ApiV1AppConfigPutRequestThemeFonts {
  /// Returns a new [ApiV1AppConfigPutRequestThemeFonts] instance.
  ApiV1AppConfigPutRequestThemeFonts({

     this.display,

     this.body,

     this.mono,
  });

  @JsonKey(
    
    name: r'display',
    required: false,
    includeIfNull: false,
  )


  final String? display;



  @JsonKey(
    
    name: r'body',
    required: false,
    includeIfNull: false,
  )


  final String? body;



  @JsonKey(
    
    name: r'mono',
    required: false,
    includeIfNull: false,
  )


  final String? mono;





    @override
    bool operator ==(Object other) => identical(this, other) || other is ApiV1AppConfigPutRequestThemeFonts &&
      other.display == display &&
      other.body == body &&
      other.mono == mono;

    @override
    int get hashCode =>
        display.hashCode +
        body.hashCode +
        mono.hashCode;

  factory ApiV1AppConfigPutRequestThemeFonts.fromJson(Map<String, dynamic> json) => _$ApiV1AppConfigPutRequestThemeFontsFromJson(json);

  Map<String, dynamic> toJson() => _$ApiV1AppConfigPutRequestThemeFontsToJson(this);

  @override
  String toString() {
    return toJson().toString();
  }

}

