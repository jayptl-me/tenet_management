//
// AUTO-GENERATED FILE, DO NOT MODIFY!
//

// ignore_for_file: unused_element
import 'package:pg_api_client/src/model/api_v1_app_config_put_request_features.dart';
import 'package:pg_api_client/src/model/api_v1_app_config_put_request_theme.dart';
import 'package:pg_api_client/src/model/api_v1_app_config_put_request_address.dart';
import 'package:pg_api_client/src/model/api_v1_app_config_put_request_room_pricing.dart';
import 'package:pg_api_client/src/model/api_v1_app_config_put_request_social_links.dart';
import 'package:pg_api_client/src/model/api_v1_app_config_put_request_testimonials_inner.dart';
import 'package:pg_api_client/src/model/api_v1_app_config_put_request_amenity_definitions_inner.dart';
import 'package:json_annotation/json_annotation.dart';

part 'api_v1_app_config_put_request.g.dart';


@JsonSerializable(
  checked: true,
  createToJson: true,
  disallowUnrecognizedKeys: false,
  explicitToJson: true,
)
class ApiV1AppConfigPutRequest {
  /// Returns a new [ApiV1AppConfigPutRequest] instance.
  ApiV1AppConfigPutRequest({

     this.pgName,

     this.tagline,

     this.logoUrl,

     this.heroImageUrl,

     this.address,

     this.phone,

     this.email,

     this.upiId,

     this.upiPayeeName,

     this.socialLinks,

     this.googleMapsEmbedUrl,

     this.amenities,

     this.roomPricing,

     this.primaryColor,

     this.primaryColorLight,

     this.primaryColorDark,

     this.landingHeroHeadline,

     this.landingHeroSubline,

     this.testimonials,

     this.termsAndConditions,

     this.features,

     this.theme,

     this.gstNumber,

     this.panNumber,

     this.amenityDefinitions,
  });

  @JsonKey(
    
    name: r'pgName',
    required: false,
    includeIfNull: false,
  )


  final String? pgName;



  @JsonKey(
    
    name: r'tagline',
    required: false,
    includeIfNull: false,
  )


  final String? tagline;



  @JsonKey(
    
    name: r'logoUrl',
    required: false,
    includeIfNull: false,
  )


  final String? logoUrl;



  @JsonKey(
    
    name: r'heroImageUrl',
    required: false,
    includeIfNull: false,
  )


  final String? heroImageUrl;



  @JsonKey(
    
    name: r'address',
    required: false,
    includeIfNull: false,
  )


  final ApiV1AppConfigPutRequestAddress? address;



  @JsonKey(
    
    name: r'phone',
    required: false,
    includeIfNull: false,
  )


  final String? phone;



  @JsonKey(
    
    name: r'email',
    required: false,
    includeIfNull: false,
  )


  final String? email;



  @JsonKey(
    
    name: r'upiId',
    required: false,
    includeIfNull: false,
  )


  final String? upiId;



  @JsonKey(
    
    name: r'upiPayeeName',
    required: false,
    includeIfNull: false,
  )


  final String? upiPayeeName;



  @JsonKey(
    
    name: r'socialLinks',
    required: false,
    includeIfNull: false,
  )


  final ApiV1AppConfigPutRequestSocialLinks? socialLinks;



  @JsonKey(
    
    name: r'googleMapsEmbedUrl',
    required: false,
    includeIfNull: false,
  )


  final String? googleMapsEmbedUrl;



  @JsonKey(
    
    name: r'amenities',
    required: false,
    includeIfNull: false,
  )


  final List<String>? amenities;



  @JsonKey(
    
    name: r'roomPricing',
    required: false,
    includeIfNull: false,
  )


  final ApiV1AppConfigPutRequestRoomPricing? roomPricing;



  @JsonKey(
    
    name: r'primaryColor',
    required: false,
    includeIfNull: false,
  )


  final String? primaryColor;



  @JsonKey(
    
    name: r'primaryColorLight',
    required: false,
    includeIfNull: false,
  )


  final String? primaryColorLight;



  @JsonKey(
    
    name: r'primaryColorDark',
    required: false,
    includeIfNull: false,
  )


  final String? primaryColorDark;



  @JsonKey(
    
    name: r'landingHeroHeadline',
    required: false,
    includeIfNull: false,
  )


  final String? landingHeroHeadline;



  @JsonKey(
    
    name: r'landingHeroSubline',
    required: false,
    includeIfNull: false,
  )


  final String? landingHeroSubline;



  @JsonKey(
    
    name: r'testimonials',
    required: false,
    includeIfNull: false,
  )


  final List<ApiV1AppConfigPutRequestTestimonialsInner>? testimonials;



  @JsonKey(
    
    name: r'termsAndConditions',
    required: false,
    includeIfNull: false,
  )


  final String? termsAndConditions;



  @JsonKey(
    
    name: r'features',
    required: false,
    includeIfNull: false,
  )


  final ApiV1AppConfigPutRequestFeatures? features;



  @JsonKey(
    
    name: r'theme',
    required: false,
    includeIfNull: false,
  )


  final ApiV1AppConfigPutRequestTheme? theme;



  @JsonKey(
    
    name: r'gstNumber',
    required: false,
    includeIfNull: false,
  )


  final String? gstNumber;



  @JsonKey(
    
    name: r'panNumber',
    required: false,
    includeIfNull: false,
  )


  final String? panNumber;



  @JsonKey(
    
    name: r'amenityDefinitions',
    required: false,
    includeIfNull: false,
  )


  final List<ApiV1AppConfigPutRequestAmenityDefinitionsInner>? amenityDefinitions;





    @override
    bool operator ==(Object other) => identical(this, other) || other is ApiV1AppConfigPutRequest &&
      other.pgName == pgName &&
      other.tagline == tagline &&
      other.logoUrl == logoUrl &&
      other.heroImageUrl == heroImageUrl &&
      other.address == address &&
      other.phone == phone &&
      other.email == email &&
      other.upiId == upiId &&
      other.upiPayeeName == upiPayeeName &&
      other.socialLinks == socialLinks &&
      other.googleMapsEmbedUrl == googleMapsEmbedUrl &&
      other.amenities == amenities &&
      other.roomPricing == roomPricing &&
      other.primaryColor == primaryColor &&
      other.primaryColorLight == primaryColorLight &&
      other.primaryColorDark == primaryColorDark &&
      other.landingHeroHeadline == landingHeroHeadline &&
      other.landingHeroSubline == landingHeroSubline &&
      other.testimonials == testimonials &&
      other.termsAndConditions == termsAndConditions &&
      other.features == features &&
      other.theme == theme &&
      other.gstNumber == gstNumber &&
      other.panNumber == panNumber &&
      other.amenityDefinitions == amenityDefinitions;

    @override
    int get hashCode =>
        pgName.hashCode +
        tagline.hashCode +
        logoUrl.hashCode +
        heroImageUrl.hashCode +
        address.hashCode +
        phone.hashCode +
        email.hashCode +
        upiId.hashCode +
        upiPayeeName.hashCode +
        socialLinks.hashCode +
        googleMapsEmbedUrl.hashCode +
        amenities.hashCode +
        roomPricing.hashCode +
        primaryColor.hashCode +
        primaryColorLight.hashCode +
        primaryColorDark.hashCode +
        landingHeroHeadline.hashCode +
        landingHeroSubline.hashCode +
        testimonials.hashCode +
        termsAndConditions.hashCode +
        features.hashCode +
        theme.hashCode +
        gstNumber.hashCode +
        panNumber.hashCode +
        amenityDefinitions.hashCode;

  factory ApiV1AppConfigPutRequest.fromJson(Map<String, dynamic> json) => _$ApiV1AppConfigPutRequestFromJson(json);

  Map<String, dynamic> toJson() => _$ApiV1AppConfigPutRequestToJson(this);

  @override
  String toString() {
    return toJson().toString();
  }

}

