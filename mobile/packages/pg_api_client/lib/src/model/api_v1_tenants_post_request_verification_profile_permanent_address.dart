//
// AUTO-GENERATED FILE, DO NOT MODIFY!
//

// ignore_for_file: unused_element
import 'package:json_annotation/json_annotation.dart';

part 'api_v1_tenants_post_request_verification_profile_permanent_address.g.dart';


@JsonSerializable(
  checked: true,
  createToJson: true,
  disallowUnrecognizedKeys: false,
  explicitToJson: true,
)
class ApiV1TenantsPostRequestVerificationProfilePermanentAddress {
  /// Returns a new [ApiV1TenantsPostRequestVerificationProfilePermanentAddress] instance.
  ApiV1TenantsPostRequestVerificationProfilePermanentAddress({

     this.street,

     this.city,

     this.district,

     this.state,

     this.pincode,

     this.policeStation,
  });

  @JsonKey(
    
    name: r'street',
    required: false,
    includeIfNull: false,
  )


  final String? street;



  @JsonKey(
    
    name: r'city',
    required: false,
    includeIfNull: false,
  )


  final String? city;



  @JsonKey(
    
    name: r'district',
    required: false,
    includeIfNull: false,
  )


  final String? district;



  @JsonKey(
    
    name: r'state',
    required: false,
    includeIfNull: false,
  )


  final String? state;



  @JsonKey(
    
    name: r'pincode',
    required: false,
    includeIfNull: false,
  )


  final String? pincode;



  @JsonKey(
    
    name: r'policeStation',
    required: false,
    includeIfNull: false,
  )


  final String? policeStation;





    @override
    bool operator ==(Object other) => identical(this, other) || other is ApiV1TenantsPostRequestVerificationProfilePermanentAddress &&
      other.street == street &&
      other.city == city &&
      other.district == district &&
      other.state == state &&
      other.pincode == pincode &&
      other.policeStation == policeStation;

    @override
    int get hashCode =>
        street.hashCode +
        city.hashCode +
        district.hashCode +
        state.hashCode +
        pincode.hashCode +
        policeStation.hashCode;

  factory ApiV1TenantsPostRequestVerificationProfilePermanentAddress.fromJson(Map<String, dynamic> json) => _$ApiV1TenantsPostRequestVerificationProfilePermanentAddressFromJson(json);

  Map<String, dynamic> toJson() => _$ApiV1TenantsPostRequestVerificationProfilePermanentAddressToJson(this);

  @override
  String toString() {
    return toJson().toString();
  }

}

