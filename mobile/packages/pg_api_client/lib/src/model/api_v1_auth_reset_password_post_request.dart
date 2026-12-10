//
// AUTO-GENERATED FILE, DO NOT MODIFY!
//

// ignore_for_file: unused_element
import 'package:json_annotation/json_annotation.dart';

part 'api_v1_auth_reset_password_post_request.g.dart';


@JsonSerializable(
  checked: true,
  createToJson: true,
  disallowUnrecognizedKeys: false,
  explicitToJson: true,
)
class ApiV1AuthResetPasswordPostRequest {
  /// Returns a new [ApiV1AuthResetPasswordPostRequest] instance.
  ApiV1AuthResetPasswordPostRequest({

    required  this.token,

    required  this.password,
  });

  @JsonKey(
    
    name: r'token',
    required: true,
    includeIfNull: false,
  )


  final String token;



  @JsonKey(
    
    name: r'password',
    required: true,
    includeIfNull: false,
  )


  final String password;





    @override
    bool operator ==(Object other) => identical(this, other) || other is ApiV1AuthResetPasswordPostRequest &&
      other.token == token &&
      other.password == password;

    @override
    int get hashCode =>
        token.hashCode +
        password.hashCode;

  factory ApiV1AuthResetPasswordPostRequest.fromJson(Map<String, dynamic> json) => _$ApiV1AuthResetPasswordPostRequestFromJson(json);

  Map<String, dynamic> toJson() => _$ApiV1AuthResetPasswordPostRequestToJson(this);

  @override
  String toString() {
    return toJson().toString();
  }

}

