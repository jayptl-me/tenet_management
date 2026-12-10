//
// AUTO-GENERATED FILE, DO NOT MODIFY!
//

// ignore_for_file: unused_element
import 'package:json_annotation/json_annotation.dart';

part 'api_v1_app_config_put_request_room_pricing.g.dart';


@JsonSerializable(
  checked: true,
  createToJson: true,
  disallowUnrecognizedKeys: false,
  explicitToJson: true,
)
class ApiV1AppConfigPutRequestRoomPricing {
  /// Returns a new [ApiV1AppConfigPutRequestRoomPricing] instance.
  ApiV1AppConfigPutRequestRoomPricing({

    required  this.sharing2,

    required  this.sharing3,

    required  this.sharing4,
  });

          // minimum: 0
  @JsonKey(
    
    name: r'sharing2',
    required: true,
    includeIfNull: false,
  )


  final num sharing2;



          // minimum: 0
  @JsonKey(
    
    name: r'sharing3',
    required: true,
    includeIfNull: false,
  )


  final num sharing3;



          // minimum: 0
  @JsonKey(
    
    name: r'sharing4',
    required: true,
    includeIfNull: false,
  )


  final num sharing4;





    @override
    bool operator ==(Object other) => identical(this, other) || other is ApiV1AppConfigPutRequestRoomPricing &&
      other.sharing2 == sharing2 &&
      other.sharing3 == sharing3 &&
      other.sharing4 == sharing4;

    @override
    int get hashCode =>
        sharing2.hashCode +
        sharing3.hashCode +
        sharing4.hashCode;

  factory ApiV1AppConfigPutRequestRoomPricing.fromJson(Map<String, dynamic> json) => _$ApiV1AppConfigPutRequestRoomPricingFromJson(json);

  Map<String, dynamic> toJson() => _$ApiV1AppConfigPutRequestRoomPricingToJson(this);

  @override
  String toString() {
    return toJson().toString();
  }

}

