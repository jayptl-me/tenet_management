//
// AUTO-GENERATED FILE, DO NOT MODIFY!
//

// ignore_for_file: unused_element
import 'package:json_annotation/json_annotation.dart';

part 'api_v1_guardians_id_put_request.g.dart';


@JsonSerializable(
  checked: true,
  createToJson: true,
  disallowUnrecognizedKeys: false,
  explicitToJson: true,
)
class ApiV1GuardiansIdPutRequest {
  /// Returns a new [ApiV1GuardiansIdPutRequest] instance.
  ApiV1GuardiansIdPutRequest({

     this.name,

     this.phone,

     this.email,

     this.relation,

     this.isActive,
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
    
    name: r'email',
    required: false,
    includeIfNull: false,
  )


  final String? email;



  @JsonKey(
    
    name: r'relation',
    required: false,
    includeIfNull: false,
  )


  final ApiV1GuardiansIdPutRequestRelationEnum? relation;



  @JsonKey(
    
    name: r'isActive',
    required: false,
    includeIfNull: false,
  )


  final bool? isActive;





    @override
    bool operator ==(Object other) => identical(this, other) || other is ApiV1GuardiansIdPutRequest &&
      other.name == name &&
      other.phone == phone &&
      other.email == email &&
      other.relation == relation &&
      other.isActive == isActive;

    @override
    int get hashCode =>
        name.hashCode +
        phone.hashCode +
        email.hashCode +
        relation.hashCode +
        isActive.hashCode;

  factory ApiV1GuardiansIdPutRequest.fromJson(Map<String, dynamic> json) => _$ApiV1GuardiansIdPutRequestFromJson(json);

  Map<String, dynamic> toJson() => _$ApiV1GuardiansIdPutRequestToJson(this);

  @override
  String toString() {
    return toJson().toString();
  }

}


enum ApiV1GuardiansIdPutRequestRelationEnum {
@JsonValue(r'father')
father(r'father'),
@JsonValue(r'mother')
mother(r'mother'),
@JsonValue(r'guardian')
guardian(r'guardian'),
@JsonValue(r'other')
other(r'other');

const ApiV1GuardiansIdPutRequestRelationEnum(this.value);

final String value;

@override
String toString() => value;
}


