//
// AUTO-GENERATED FILE, DO NOT MODIFY!
//

// ignore_for_file: unused_element
import 'package:json_annotation/json_annotation.dart';

part 'api_v1_auth_password_put_request.g.dart';


@JsonSerializable(
  checked: true,
  createToJson: true,
  disallowUnrecognizedKeys: false,
  explicitToJson: true,
)
class ApiV1AuthPasswordPutRequest {
  /// Returns a new [ApiV1AuthPasswordPutRequest] instance.
  ApiV1AuthPasswordPutRequest({

    required  this.currentPassword,

    required  this.newPassword,
  });

  @JsonKey(
    
    name: r'currentPassword',
    required: true,
    includeIfNull: false,
  )


  final String currentPassword;



  @JsonKey(
    
    name: r'newPassword',
    required: true,
    includeIfNull: false,
  )


  final String newPassword;





    @override
    bool operator ==(Object other) => identical(this, other) || other is ApiV1AuthPasswordPutRequest &&
      other.currentPassword == currentPassword &&
      other.newPassword == newPassword;

    @override
    int get hashCode =>
        currentPassword.hashCode +
        newPassword.hashCode;

  factory ApiV1AuthPasswordPutRequest.fromJson(Map<String, dynamic> json) => _$ApiV1AuthPasswordPutRequestFromJson(json);

  Map<String, dynamic> toJson() => _$ApiV1AuthPasswordPutRequestToJson(this);

  @override
  String toString() {
    return toJson().toString();
  }

}

