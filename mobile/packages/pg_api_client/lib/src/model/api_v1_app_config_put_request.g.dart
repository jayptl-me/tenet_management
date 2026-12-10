// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'api_v1_app_config_put_request.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

ApiV1AppConfigPutRequest _$ApiV1AppConfigPutRequestFromJson(
  Map<String, dynamic> json,
) => $checkedCreate('ApiV1AppConfigPutRequest', json, ($checkedConvert) {
  final val = ApiV1AppConfigPutRequest(
    pgName: $checkedConvert('pgName', (v) => v as String?),
    tagline: $checkedConvert('tagline', (v) => v as String?),
    logoUrl: $checkedConvert('logoUrl', (v) => v as String?),
    heroImageUrl: $checkedConvert('heroImageUrl', (v) => v as String?),
    address: $checkedConvert(
      'address',
      (v) => v == null
          ? null
          : ApiV1AppConfigPutRequestAddress.fromJson(v as Map<String, dynamic>),
    ),
    phone: $checkedConvert('phone', (v) => v as String?),
    email: $checkedConvert('email', (v) => v as String?),
    upiId: $checkedConvert('upiId', (v) => v as String?),
    upiPayeeName: $checkedConvert('upiPayeeName', (v) => v as String?),
    socialLinks: $checkedConvert(
      'socialLinks',
      (v) => v == null
          ? null
          : ApiV1AppConfigPutRequestSocialLinks.fromJson(
              v as Map<String, dynamic>,
            ),
    ),
    googleMapsEmbedUrl: $checkedConvert(
      'googleMapsEmbedUrl',
      (v) => v as String?,
    ),
    amenities: $checkedConvert(
      'amenities',
      (v) => (v as List<dynamic>?)?.map((e) => e as String).toList(),
    ),
    roomPricing: $checkedConvert(
      'roomPricing',
      (v) => v == null
          ? null
          : ApiV1AppConfigPutRequestRoomPricing.fromJson(
              v as Map<String, dynamic>,
            ),
    ),
    primaryColor: $checkedConvert('primaryColor', (v) => v as String?),
    primaryColorLight: $checkedConvert(
      'primaryColorLight',
      (v) => v as String?,
    ),
    primaryColorDark: $checkedConvert('primaryColorDark', (v) => v as String?),
    landingHeroHeadline: $checkedConvert(
      'landingHeroHeadline',
      (v) => v as String?,
    ),
    landingHeroSubline: $checkedConvert(
      'landingHeroSubline',
      (v) => v as String?,
    ),
    testimonials: $checkedConvert(
      'testimonials',
      (v) => (v as List<dynamic>?)
          ?.map(
            (e) => ApiV1AppConfigPutRequestTestimonialsInner.fromJson(
              e as Map<String, dynamic>,
            ),
          )
          .toList(),
    ),
    termsAndConditions: $checkedConvert(
      'termsAndConditions',
      (v) => v as String?,
    ),
    features: $checkedConvert(
      'features',
      (v) => v == null
          ? null
          : ApiV1AppConfigPutRequestFeatures.fromJson(
              v as Map<String, dynamic>,
            ),
    ),
    theme: $checkedConvert(
      'theme',
      (v) => v == null
          ? null
          : ApiV1AppConfigPutRequestTheme.fromJson(v as Map<String, dynamic>),
    ),
    gstNumber: $checkedConvert('gstNumber', (v) => v as String?),
    panNumber: $checkedConvert('panNumber', (v) => v as String?),
    amenityDefinitions: $checkedConvert(
      'amenityDefinitions',
      (v) => (v as List<dynamic>?)
          ?.map(
            (e) => ApiV1AppConfigPutRequestAmenityDefinitionsInner.fromJson(
              e as Map<String, dynamic>,
            ),
          )
          .toList(),
    ),
  );
  return val;
});

Map<String, dynamic> _$ApiV1AppConfigPutRequestToJson(
  ApiV1AppConfigPutRequest instance,
) => <String, dynamic>{
  'pgName': ?instance.pgName,
  'tagline': ?instance.tagline,
  'logoUrl': ?instance.logoUrl,
  'heroImageUrl': ?instance.heroImageUrl,
  'address': ?instance.address?.toJson(),
  'phone': ?instance.phone,
  'email': ?instance.email,
  'upiId': ?instance.upiId,
  'upiPayeeName': ?instance.upiPayeeName,
  'socialLinks': ?instance.socialLinks?.toJson(),
  'googleMapsEmbedUrl': ?instance.googleMapsEmbedUrl,
  'amenities': ?instance.amenities,
  'roomPricing': ?instance.roomPricing?.toJson(),
  'primaryColor': ?instance.primaryColor,
  'primaryColorLight': ?instance.primaryColorLight,
  'primaryColorDark': ?instance.primaryColorDark,
  'landingHeroHeadline': ?instance.landingHeroHeadline,
  'landingHeroSubline': ?instance.landingHeroSubline,
  'testimonials': ?instance.testimonials?.map((e) => e.toJson()).toList(),
  'termsAndConditions': ?instance.termsAndConditions,
  'features': ?instance.features?.toJson(),
  'theme': ?instance.theme?.toJson(),
  'gstNumber': ?instance.gstNumber,
  'panNumber': ?instance.panNumber,
  'amenityDefinitions': ?instance.amenityDefinitions
      ?.map((e) => e.toJson())
      .toList(),
};
