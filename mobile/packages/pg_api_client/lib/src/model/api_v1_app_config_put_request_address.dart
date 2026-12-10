//
// AUTO-GENERATED FILE, DO NOT MODIFY!
//

// ignore_for_file: unused_element
import 'package:json_annotation/json_annotation.dart';

part 'api_v1_app_config_put_request_address.g.dart';


@JsonSerializable(
  checked: true,
  createToJson: true,
  disallowUnrecognizedKeys: false,
  explicitToJson: true,
)
class ApiV1AppConfigPutRequestAddress {
  /// Returns a new [ApiV1AppConfigPutRequestAddress] instance.
  ApiV1AppConfigPutRequestAddress({

    required  this.line1,

     this.line2,

    required  this.city,

    required  this.state,

    required  this.pincode,
  });

  @JsonKey(
    
    name: r'line1',
    required: true,
    includeIfNull: false,
  )


  final String line1;



  @JsonKey(
    
    name: r'line2',
    required: false,
    includeIfNull: false,
  )


  final String? line2;



  @JsonKey(
    
    name: r'city',
    required: true,
    includeIfNull: false,
  )


  final String city;



  @JsonKey(
    
    name: r'state',
    required: true,
    includeIfNull: false,
  )


  final String state;



  @JsonKey(
    
    name: r'pincode',
    required: true,
    includeIfNull: false,
  )


  final String pincode;





    @override
    bool operator ==(Object other) => identical(this, other) || other is ApiV1AppConfigPutRequestAddress &&
      other.line1 == line1 &&
      other.line2 == line2 &&
      other.city == city &&
      other.state == state &&
      other.pincode == pincode;

    @override
    int get hashCode =>
        line1.hashCode +
        line2.hashCode +
        city.hashCode +
        state.hashCode +
        pincode.hashCode;

  factory ApiV1AppConfigPutRequestAddress.fromJson(Map<String, dynamic> json) => _$ApiV1AppConfigPutRequestAddressFromJson(json);

  Map<String, dynamic> toJson() => _$ApiV1AppConfigPutRequestAddressToJson(this);

  @override
  String toString() {
    return toJson().toString();
  }

}

