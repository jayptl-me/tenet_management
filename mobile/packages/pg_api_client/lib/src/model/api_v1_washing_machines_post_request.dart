//
// AUTO-GENERATED FILE, DO NOT MODIFY!
//

// ignore_for_file: unused_element
import 'package:json_annotation/json_annotation.dart';

part 'api_v1_washing_machines_post_request.g.dart';


@JsonSerializable(
  checked: true,
  createToJson: true,
  disallowUnrecognizedKeys: false,
  explicitToJson: true,
)
class ApiV1WashingMachinesPostRequest {
  /// Returns a new [ApiV1WashingMachinesPostRequest] instance.
  ApiV1WashingMachinesPostRequest({

    required  this.floorId,

    required  this.machineNumber,

     this.label,

     this.status,

     this.timerDuration = 50,

     this.notes,
  });

  @JsonKey(
    
    name: r'floorId',
    required: true,
    includeIfNull: false,
  )


  final String floorId;



          // minimum: 1
  @JsonKey(
    
    name: r'machineNumber',
    required: true,
    includeIfNull: false,
  )


  final int machineNumber;



  @JsonKey(
    
    name: r'label',
    required: false,
    includeIfNull: false,
  )


  final String? label;



  @JsonKey(
    
    name: r'status',
    required: false,
    includeIfNull: false,
  )


  final ApiV1WashingMachinesPostRequestStatusEnum? status;



          // minimum: 10
          // maximum: 180
  @JsonKey(
    defaultValue: 50,
    name: r'timerDuration',
    required: false,
    includeIfNull: false,
  )


  final int? timerDuration;



  @JsonKey(
    
    name: r'notes',
    required: false,
    includeIfNull: false,
  )


  final String? notes;





    @override
    bool operator ==(Object other) => identical(this, other) || other is ApiV1WashingMachinesPostRequest &&
      other.floorId == floorId &&
      other.machineNumber == machineNumber &&
      other.label == label &&
      other.status == status &&
      other.timerDuration == timerDuration &&
      other.notes == notes;

    @override
    int get hashCode =>
        floorId.hashCode +
        machineNumber.hashCode +
        label.hashCode +
        status.hashCode +
        timerDuration.hashCode +
        notes.hashCode;

  factory ApiV1WashingMachinesPostRequest.fromJson(Map<String, dynamic> json) => _$ApiV1WashingMachinesPostRequestFromJson(json);

  Map<String, dynamic> toJson() => _$ApiV1WashingMachinesPostRequestToJson(this);

  @override
  String toString() {
    return toJson().toString();
  }

}


enum ApiV1WashingMachinesPostRequestStatusEnum {
@JsonValue(r'available')
available(r'available'),
@JsonValue(r'under_maintenance')
underMaintenance(r'under_maintenance'),
@JsonValue(r'down')
down(r'down');

const ApiV1WashingMachinesPostRequestStatusEnum(this.value);

final String value;

@override
String toString() => value;
}


