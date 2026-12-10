//
// AUTO-GENERATED FILE, DO NOT MODIFY!
//

// ignore_for_file: unused_element
import 'package:json_annotation/json_annotation.dart';

part 'api_v1_guardians_post_request.g.dart';


@JsonSerializable(
  checked: true,
  createToJson: true,
  disallowUnrecognizedKeys: false,
  explicitToJson: true,
)
class ApiV1GuardiansPostRequest {
  /// Returns a new [ApiV1GuardiansPostRequest] instance.
  ApiV1GuardiansPostRequest({

    required  this.tenantId,

    required  this.name,

    required  this.phone,

    required  this.email,

    required  this.relation,
  });

  @JsonKey(
    
    name: r'tenantId',
    required: true,
    includeIfNull: false,
  )


  final String tenantId;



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
    
    name: r'email',
    required: true,
    includeIfNull: false,
  )


  final String email;



  @JsonKey(
    
    name: r'relation',
    required: true,
    includeIfNull: false,
  )


  final ApiV1GuardiansPostRequestRelationEnum relation;





    @override
    bool operator ==(Object other) => identical(this, other) || other is ApiV1GuardiansPostRequest &&
      other.tenantId == tenantId &&
      other.name == name &&
      other.phone == phone &&
      other.email == email &&
      other.relation == relation;

    @override
    int get hashCode =>
        tenantId.hashCode +
        name.hashCode +
        phone.hashCode +
        email.hashCode +
        relation.hashCode;

  factory ApiV1GuardiansPostRequest.fromJson(Map<String, dynamic> json) => _$ApiV1GuardiansPostRequestFromJson(json);

  Map<String, dynamic> toJson() => _$ApiV1GuardiansPostRequestToJson(this);

  @override
  String toString() {
    return toJson().toString();
  }

}


enum ApiV1GuardiansPostRequestRelationEnum {
@JsonValue(r'father')
father(r'father'),
@JsonValue(r'mother')
mother(r'mother'),
@JsonValue(r'guardian')
guardian(r'guardian'),
@JsonValue(r'other')
other(r'other');

const ApiV1GuardiansPostRequestRelationEnum(this.value);

final String value;

@override
String toString() => value;
}


