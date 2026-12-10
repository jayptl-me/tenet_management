//
// AUTO-GENERATED FILE, DO NOT MODIFY!
//

// ignore_for_file: unused_element
import 'package:json_annotation/json_annotation.dart';

part 'api_v1_tenants_post_request_emergency_contact.g.dart';


@JsonSerializable(
  checked: true,
  createToJson: true,
  disallowUnrecognizedKeys: false,
  explicitToJson: true,
)
class ApiV1TenantsPostRequestEmergencyContact {
  /// Returns a new [ApiV1TenantsPostRequestEmergencyContact] instance.
  ApiV1TenantsPostRequestEmergencyContact({

    required  this.name,

    required  this.phone,

    required  this.relation,
  });

  @JsonKey(
    
    name: r'name',
    required: true,
    includeIfNull: false,
  )


  final String name;



  @JsonKey(
    
    name: r'phone',
    required: true,
    includeIfNull: false,
  )


  final String phone;



  @JsonKey(
    
    name: r'relation',
    required: true,
    includeIfNull: false,
  )


  final String relation;





    @override
    bool operator ==(Object other) => identical(this, other) || other is ApiV1TenantsPostRequestEmergencyContact &&
      other.name == name &&
      other.phone == phone &&
      other.relation == relation;

    @override
    int get hashCode =>
        name.hashCode +
        phone.hashCode +
        relation.hashCode;

  factory ApiV1TenantsPostRequestEmergencyContact.fromJson(Map<String, dynamic> json) => _$ApiV1TenantsPostRequestEmergencyContactFromJson(json);

  Map<String, dynamic> toJson() => _$ApiV1TenantsPostRequestEmergencyContactToJson(this);

  @override
  String toString() {
    return toJson().toString();
  }

}

