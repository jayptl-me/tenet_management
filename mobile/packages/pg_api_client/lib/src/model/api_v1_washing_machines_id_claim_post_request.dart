//
// AUTO-GENERATED FILE, DO NOT MODIFY!
//

// ignore_for_file: unused_element
import 'package:json_annotation/json_annotation.dart';

part 'api_v1_washing_machines_id_claim_post_request.g.dart';


@JsonSerializable(
  checked: true,
  createToJson: true,
  disallowUnrecognizedKeys: false,
  explicitToJson: true,
)
class ApiV1WashingMachinesIdClaimPostRequest {
  /// Returns a new [ApiV1WashingMachinesIdClaimPostRequest] instance.
  ApiV1WashingMachinesIdClaimPostRequest({

     this.timerDuration,
  });

          // minimum: 10
          // maximum: 180
  @JsonKey(
    
    name: r'timerDuration',
    required: false,
    includeIfNull: false,
  )


  final int? timerDuration;





    @override
    bool operator ==(Object other) => identical(this, other) || other is ApiV1WashingMachinesIdClaimPostRequest &&
      other.timerDuration == timerDuration;

    @override
    int get hashCode =>
        timerDuration.hashCode;

  factory ApiV1WashingMachinesIdClaimPostRequest.fromJson(Map<String, dynamic> json) => _$ApiV1WashingMachinesIdClaimPostRequestFromJson(json);

  Map<String, dynamic> toJson() => _$ApiV1WashingMachinesIdClaimPostRequestToJson(this);

  @override
  String toString() {
    return toJson().toString();
  }

}

