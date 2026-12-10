//
// AUTO-GENERATED FILE, DO NOT MODIFY!
//

// ignore_for_file: unused_element
import 'package:json_annotation/json_annotation.dart';

part 'api_v1_washing_machines_id_put_request.g.dart';


@JsonSerializable(
  checked: true,
  createToJson: true,
  disallowUnrecognizedKeys: false,
  explicitToJson: true,
)
class ApiV1WashingMachinesIdPutRequest {
  /// Returns a new [ApiV1WashingMachinesIdPutRequest] instance.
  ApiV1WashingMachinesIdPutRequest({

     this.label,

     this.machineNumber,

     this.status,

     this.timerDuration,

     this.notes,
  });

  @JsonKey(
    
    name: r'label',
    required: false,
    includeIfNull: false,
  )


  final String? label;



          // minimum: 1
  @JsonKey(
    
    name: r'machineNumber',
    required: false,
    includeIfNull: false,
  )


  final int? machineNumber;



  @JsonKey(
    
    name: r'status',
    required: false,
    includeIfNull: false,
  )


  final ApiV1WashingMachinesIdPutRequestStatusEnum? status;



          // minimum: 10
          // maximum: 180
  @JsonKey(
    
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
    bool operator ==(Object other) => identical(this, other) || other is ApiV1WashingMachinesIdPutRequest &&
      other.label == label &&
      other.machineNumber == machineNumber &&
      other.status == status &&
      other.timerDuration == timerDuration &&
      other.notes == notes;

    @override
    int get hashCode =>
        label.hashCode +
        machineNumber.hashCode +
        status.hashCode +
        timerDuration.hashCode +
        notes.hashCode;

  factory ApiV1WashingMachinesIdPutRequest.fromJson(Map<String, dynamic> json) => _$ApiV1WashingMachinesIdPutRequestFromJson(json);

  Map<String, dynamic> toJson() => _$ApiV1WashingMachinesIdPutRequestToJson(this);

  @override
  String toString() {
    return toJson().toString();
  }

}


enum ApiV1WashingMachinesIdPutRequestStatusEnum {
@JsonValue(r'available')
available(r'available'),
@JsonValue(r'under_maintenance')
underMaintenance(r'under_maintenance'),
@JsonValue(r'down')
down(r'down');

const ApiV1WashingMachinesIdPutRequestStatusEnum(this.value);

final String value;

@override
String toString() => value;
}


