//
// AUTO-GENERATED FILE, DO NOT MODIFY!
//

// ignore_for_file: unused_element
import 'package:json_annotation/json_annotation.dart';

part 'api_v1_app_config_put_request_social_links.g.dart';


@JsonSerializable(
  checked: true,
  createToJson: true,
  disallowUnrecognizedKeys: false,
  explicitToJson: true,
)
class ApiV1AppConfigPutRequestSocialLinks {
  /// Returns a new [ApiV1AppConfigPutRequestSocialLinks] instance.
  ApiV1AppConfigPutRequestSocialLinks({

     this.facebook,

     this.instagram,

     this.whatsapp,

     this.youtube,
  });

  @JsonKey(
    
    name: r'facebook',
    required: false,
    includeIfNull: false,
  )


  final String? facebook;



  @JsonKey(
    
    name: r'instagram',
    required: false,
    includeIfNull: false,
  )


  final String? instagram;



  @JsonKey(
    
    name: r'whatsapp',
    required: false,
    includeIfNull: false,
  )


  final String? whatsapp;



  @JsonKey(
    
    name: r'youtube',
    required: false,
    includeIfNull: false,
  )


  final String? youtube;





    @override
    bool operator ==(Object other) => identical(this, other) || other is ApiV1AppConfigPutRequestSocialLinks &&
      other.facebook == facebook &&
      other.instagram == instagram &&
      other.whatsapp == whatsapp &&
      other.youtube == youtube;

    @override
    int get hashCode =>
        facebook.hashCode +
        instagram.hashCode +
        whatsapp.hashCode +
        youtube.hashCode;

  factory ApiV1AppConfigPutRequestSocialLinks.fromJson(Map<String, dynamic> json) => _$ApiV1AppConfigPutRequestSocialLinksFromJson(json);

  Map<String, dynamic> toJson() => _$ApiV1AppConfigPutRequestSocialLinksToJson(this);

  @override
  String toString() {
    return toJson().toString();
  }

}

