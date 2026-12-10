// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'api_v1_complaints_id_photos_post_request.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

ApiV1ComplaintsIdPhotosPostRequest _$ApiV1ComplaintsIdPhotosPostRequestFromJson(
  Map<String, dynamic> json,
) => $checkedCreate('ApiV1ComplaintsIdPhotosPostRequest', json, (
  $checkedConvert,
) {
  $checkKeys(json, requiredKeys: const ['photos']);
  final val = ApiV1ComplaintsIdPhotosPostRequest(
    photos: $checkedConvert(
      'photos',
      (v) => (v as List<dynamic>).map((e) => e as String).toList(),
    ),
  );
  return val;
});

Map<String, dynamic> _$ApiV1ComplaintsIdPhotosPostRequestToJson(
  ApiV1ComplaintsIdPhotosPostRequest instance,
) => <String, dynamic>{'photos': instance.photos};
