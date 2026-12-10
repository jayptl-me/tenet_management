//
// AUTO-GENERATED FILE, DO NOT MODIFY!
//

// ignore_for_file: unused_element
import 'package:json_annotation/json_annotation.dart';

part 'api_v1_tenants_post_request_verification_profile_occupation.g.dart';


@JsonSerializable(
  checked: true,
  createToJson: true,
  disallowUnrecognizedKeys: false,
  explicitToJson: true,
)
class ApiV1TenantsPostRequestVerificationProfileOccupation {
  /// Returns a new [ApiV1TenantsPostRequestVerificationProfileOccupation] instance.
  ApiV1TenantsPostRequestVerificationProfileOccupation({

     this.category,

     this.organizationName,

     this.officeAddress,

     this.idNumber,

     this.contactPhone,
  });

  @JsonKey(
    
    name: r'category',
    required: false,
    includeIfNull: false,
  )


  final ApiV1TenantsPostRequestVerificationProfileOccupationCategoryEnum? category;



  @JsonKey(
    
    name: r'organizationName',
    required: false,
    includeIfNull: false,
  )


  final String? organizationName;



  @JsonKey(
    
    name: r'officeAddress',
    required: false,
    includeIfNull: false,
  )


  final String? officeAddress;



  @JsonKey(
    
    name: r'idNumber',
    required: false,
    includeIfNull: false,
  )


  final String? idNumber;



  @JsonKey(
    
    name: r'contactPhone',
    required: false,
    includeIfNull: false,
  )


  final String? contactPhone;





    @override
    bool operator ==(Object other) => identical(this, other) || other is ApiV1TenantsPostRequestVerificationProfileOccupation &&
      other.category == category &&
      other.organizationName == organizationName &&
      other.officeAddress == officeAddress &&
      other.idNumber == idNumber &&
      other.contactPhone == contactPhone;

    @override
    int get hashCode =>
        category.hashCode +
        organizationName.hashCode +
        officeAddress.hashCode +
        idNumber.hashCode +
        contactPhone.hashCode;

  factory ApiV1TenantsPostRequestVerificationProfileOccupation.fromJson(Map<String, dynamic> json) => _$ApiV1TenantsPostRequestVerificationProfileOccupationFromJson(json);

  Map<String, dynamic> toJson() => _$ApiV1TenantsPostRequestVerificationProfileOccupationToJson(this);

  @override
  String toString() {
    return toJson().toString();
  }

}


enum ApiV1TenantsPostRequestVerificationProfileOccupationCategoryEnum {
@JsonValue(r'salaried')
salaried(r'salaried'),
@JsonValue(r'student')
student(r'student'),
@JsonValue(r'business')
business(r'business'),
@JsonValue(r'other')
other(r'other');

const ApiV1TenantsPostRequestVerificationProfileOccupationCategoryEnum(this.value);

final String value;

@override
String toString() => value;
}


