//
// AUTO-GENERATED FILE, DO NOT MODIFY!
//

// ignore_for_file: unused_element
import 'package:json_annotation/json_annotation.dart';

part 'api_v1_tenants_id_reinstate_post_request.g.dart';


@JsonSerializable(
  checked: true,
  createToJson: true,
  disallowUnrecognizedKeys: false,
  explicitToJson: true,
)
class ApiV1TenantsIdReinstatePostRequest {
  /// Returns a new [ApiV1TenantsIdReinstatePostRequest] instance.
  ApiV1TenantsIdReinstatePostRequest({

     this.roomId,

     this.bedId,
  });

  @JsonKey(
    
    name: r'roomId',
    required: false,
    includeIfNull: false,
  )


  final String? roomId;



  @JsonKey(
    
    name: r'bedId',
    required: false,
    includeIfNull: false,
  )


  final ApiV1TenantsIdReinstatePostRequestBedIdEnum? bedId;





    @override
    bool operator ==(Object other) => identical(this, other) || other is ApiV1TenantsIdReinstatePostRequest &&
      other.roomId == roomId &&
      other.bedId == bedId;

    @override
    int get hashCode =>
        roomId.hashCode +
        bedId.hashCode;

  factory ApiV1TenantsIdReinstatePostRequest.fromJson(Map<String, dynamic> json) => _$ApiV1TenantsIdReinstatePostRequestFromJson(json);

  Map<String, dynamic> toJson() => _$ApiV1TenantsIdReinstatePostRequestToJson(this);

  @override
  String toString() {
    return toJson().toString();
  }

}


enum ApiV1TenantsIdReinstatePostRequestBedIdEnum {
@JsonValue(r'A')
A(r'A'),
@JsonValue(r'B')
B(r'B'),
@JsonValue(r'C')
C(r'C'),
@JsonValue(r'D')
D(r'D');

const ApiV1TenantsIdReinstatePostRequestBedIdEnum(this.value);

final String value;

@override
String toString() => value;
}


