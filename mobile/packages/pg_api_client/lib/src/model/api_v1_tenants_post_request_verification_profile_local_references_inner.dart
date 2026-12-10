//
// AUTO-GENERATED FILE, DO NOT MODIFY!
//

// ignore_for_file: unused_element
import 'package:json_annotation/json_annotation.dart';

part 'api_v1_tenants_post_request_verification_profile_local_references_inner.g.dart';


@JsonSerializable(
  checked: true,
  createToJson: true,
  disallowUnrecognizedKeys: false,
  explicitToJson: true,
)
class ApiV1TenantsPostRequestVerificationProfileLocalReferencesInner {
  /// Returns a new [ApiV1TenantsPostRequestVerificationProfileLocalReferencesInner] instance.
  ApiV1TenantsPostRequestVerificationProfileLocalReferencesInner({

     this.name,

     this.phone,

     this.relation,

     this.address,
  });

  @JsonKey(
    
    name: r'name',
    required: false,
    includeIfNull: false,
  )


  final String? name;



  @JsonKey(
    
    name: r'phone',
    required: false,
    includeIfNull: false,
  )


  final String? phone;



  @JsonKey(
    
    name: r'relation',
    required: false,
    includeIfNull: false,
  )


  final String? relation;



  @JsonKey(
    
    name: r'address',
    required: false,
    includeIfNull: false,
  )


  final String? address;





    @override
    bool operator ==(Object other) => identical(this, other) || other is ApiV1TenantsPostRequestVerificationProfileLocalReferencesInner &&
      other.name == name &&
      other.phone == phone &&
      other.relation == relation &&
      other.address == address;

    @override
    int get hashCode =>
        name.hashCode +
        phone.hashCode +
        relation.hashCode +
        address.hashCode;

  factory ApiV1TenantsPostRequestVerificationProfileLocalReferencesInner.fromJson(Map<String, dynamic> json) => _$ApiV1TenantsPostRequestVerificationProfileLocalReferencesInnerFromJson(json);

  Map<String, dynamic> toJson() => _$ApiV1TenantsPostRequestVerificationProfileLocalReferencesInnerToJson(this);

  @override
  String toString() {
    return toJson().toString();
  }

}

