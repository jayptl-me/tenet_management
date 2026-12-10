//
// AUTO-GENERATED FILE, DO NOT MODIFY!
//

// ignore_for_file: unused_element
import 'package:json_annotation/json_annotation.dart';

part 'api_v1_tenants_id_put_request_user.g.dart';


@JsonSerializable(
  checked: true,
  createToJson: true,
  disallowUnrecognizedKeys: false,
  explicitToJson: true,
)
class ApiV1TenantsIdPutRequestUser {
  /// Returns a new [ApiV1TenantsIdPutRequestUser] instance.
  ApiV1TenantsIdPutRequestUser({

     this.name,

     this.email,

     this.phone,
  });

  @JsonKey(
    
    name: r'name',
    required: false,
    includeIfNull: false,
  )


  final String? name;



  @JsonKey(
    
    name: r'email',
    required: false,
    includeIfNull: false,
  )


  final String? email;



  @JsonKey(
    
    name: r'phone',
    required: false,
    includeIfNull: false,
  )


  final String? phone;





    @override
    bool operator ==(Object other) => identical(this, other) || other is ApiV1TenantsIdPutRequestUser &&
      other.name == name &&
      other.email == email &&
      other.phone == phone;

    @override
    int get hashCode =>
        name.hashCode +
        email.hashCode +
        phone.hashCode;

  factory ApiV1TenantsIdPutRequestUser.fromJson(Map<String, dynamic> json) => _$ApiV1TenantsIdPutRequestUserFromJson(json);

  Map<String, dynamic> toJson() => _$ApiV1TenantsIdPutRequestUserToJson(this);

  @override
  String toString() {
    return toJson().toString();
  }

}

