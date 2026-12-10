//
// AUTO-GENERATED FILE, DO NOT MODIFY!
//

// ignore_for_file: unused_element
import 'package:json_annotation/json_annotation.dart';

part 'api_v1_complaints_id_photos_post_request.g.dart';


@JsonSerializable(
  checked: true,
  createToJson: true,
  disallowUnrecognizedKeys: false,
  explicitToJson: true,
)
class ApiV1ComplaintsIdPhotosPostRequest {
  /// Returns a new [ApiV1ComplaintsIdPhotosPostRequest] instance.
  ApiV1ComplaintsIdPhotosPostRequest({

    required  this.photos,
  });

  @JsonKey(
    
    name: r'photos',
    required: true,
    includeIfNull: false,
  )


  final List<String> photos;





    @override
    bool operator ==(Object other) => identical(this, other) || other is ApiV1ComplaintsIdPhotosPostRequest &&
      other.photos == photos;

    @override
    int get hashCode =>
        photos.hashCode;

  factory ApiV1ComplaintsIdPhotosPostRequest.fromJson(Map<String, dynamic> json) => _$ApiV1ComplaintsIdPhotosPostRequestFromJson(json);

  Map<String, dynamic> toJson() => _$ApiV1ComplaintsIdPhotosPostRequestToJson(this);

  @override
  String toString() {
    return toJson().toString();
  }

}

