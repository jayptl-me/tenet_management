// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'api_v1_app_config_put_request_social_links.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

ApiV1AppConfigPutRequestSocialLinks
_$ApiV1AppConfigPutRequestSocialLinksFromJson(Map<String, dynamic> json) =>
    $checkedCreate('ApiV1AppConfigPutRequestSocialLinks', json, (
      $checkedConvert,
    ) {
      final val = ApiV1AppConfigPutRequestSocialLinks(
        facebook: $checkedConvert('facebook', (v) => v as String?),
        instagram: $checkedConvert('instagram', (v) => v as String?),
        whatsapp: $checkedConvert('whatsapp', (v) => v as String?),
        youtube: $checkedConvert('youtube', (v) => v as String?),
      );
      return val;
    });

Map<String, dynamic> _$ApiV1AppConfigPutRequestSocialLinksToJson(
  ApiV1AppConfigPutRequestSocialLinks instance,
) => <String, dynamic>{
  'facebook': ?instance.facebook,
  'instagram': ?instance.instagram,
  'whatsapp': ?instance.whatsapp,
  'youtube': ?instance.youtube,
};
