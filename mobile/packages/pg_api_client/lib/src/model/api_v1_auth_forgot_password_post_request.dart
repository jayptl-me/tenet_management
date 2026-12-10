//
// AUTO-GENERATED FILE, DO NOT MODIFY!
//

// ignore_for_file: unused_element
import 'package:json_annotation/json_annotation.dart';

part 'api_v1_auth_forgot_password_post_request.g.dart';


@JsonSerializable(
  checked: true,
  createToJson: true,
  disallowUnrecognizedKeys: false,
  explicitToJson: true,
)
class ApiV1AuthForgotPasswordPostRequest {
  /// Returns a new [ApiV1AuthForgotPasswordPostRequest] instance.
  ApiV1AuthForgotPasswordPostRequest({

    required  this.email,
  });

  @JsonKey(
    
    name: r'email',
    required: true,
    includeIfNull: false,
  )


  final String email;





    @override
    bool operator ==(Object other) => identical(this, other) || other is ApiV1AuthForgotPasswordPostRequest &&
      other.email == email;

    @override
    int get hashCode =>
        email.hashCode;

  factory ApiV1AuthForgotPasswordPostRequest.fromJson(Map<String, dynamic> json) => _$ApiV1AuthForgotPasswordPostRequestFromJson(json);

  Map<String, dynamic> toJson() => _$ApiV1AuthForgotPasswordPostRequestToJson(this);

  @override
  String toString() {
    return toJson().toString();
  }

}

