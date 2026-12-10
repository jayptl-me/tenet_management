//
// AUTO-GENERATED FILE, DO NOT MODIFY!
//

// ignore_for_file: unused_element
import 'package:json_annotation/json_annotation.dart';

part 'api_v1_auth_login_post_request.g.dart';


@JsonSerializable(
  checked: true,
  createToJson: true,
  disallowUnrecognizedKeys: false,
  explicitToJson: true,
)
class ApiV1AuthLoginPostRequest {
  /// Returns a new [ApiV1AuthLoginPostRequest] instance.
  ApiV1AuthLoginPostRequest({

    required  this.email,

    required  this.password,
  });

  @JsonKey(
    
    name: r'email',
    required: true,
    includeIfNull: false,
  )


  final String email;



  @JsonKey(
    
    name: r'password',
    required: true,
    includeIfNull: false,
  )


  final String password;





    @override
    bool operator ==(Object other) => identical(this, other) || other is ApiV1AuthLoginPostRequest &&
      other.email == email &&
      other.password == password;

    @override
    int get hashCode =>
        email.hashCode +
        password.hashCode;

  factory ApiV1AuthLoginPostRequest.fromJson(Map<String, dynamic> json) => _$ApiV1AuthLoginPostRequestFromJson(json);

  Map<String, dynamic> toJson() => _$ApiV1AuthLoginPostRequestToJson(this);

  @override
  String toString() {
    return toJson().toString();
  }

}

