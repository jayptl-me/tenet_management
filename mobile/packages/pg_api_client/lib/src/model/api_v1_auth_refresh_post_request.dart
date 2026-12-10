//
// AUTO-GENERATED FILE, DO NOT MODIFY!
//

// ignore_for_file: unused_element
import 'package:json_annotation/json_annotation.dart';

part 'api_v1_auth_refresh_post_request.g.dart';


@JsonSerializable(
  checked: true,
  createToJson: true,
  disallowUnrecognizedKeys: false,
  explicitToJson: true,
)
class ApiV1AuthRefreshPostRequest {
  /// Returns a new [ApiV1AuthRefreshPostRequest] instance.
  ApiV1AuthRefreshPostRequest({

    required  this.refreshToken,
  });

  @JsonKey(
    
    name: r'refreshToken',
    required: true,
    includeIfNull: false,
  )


  final String refreshToken;





    @override
    bool operator ==(Object other) => identical(this, other) || other is ApiV1AuthRefreshPostRequest &&
      other.refreshToken == refreshToken;

    @override
    int get hashCode =>
        refreshToken.hashCode;

  factory ApiV1AuthRefreshPostRequest.fromJson(Map<String, dynamic> json) => _$ApiV1AuthRefreshPostRequestFromJson(json);

  Map<String, dynamic> toJson() => _$ApiV1AuthRefreshPostRequestToJson(this);

  @override
  String toString() {
    return toJson().toString();
  }

}

