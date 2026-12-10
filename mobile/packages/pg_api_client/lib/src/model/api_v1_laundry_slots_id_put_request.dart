//
// AUTO-GENERATED FILE, DO NOT MODIFY!
//

// ignore_for_file: unused_element
import 'package:json_annotation/json_annotation.dart';

part 'api_v1_laundry_slots_id_put_request.g.dart';


@JsonSerializable(
  checked: true,
  createToJson: true,
  disallowUnrecognizedKeys: false,
  explicitToJson: true,
)
class ApiV1LaundrySlotsIdPutRequest {
  /// Returns a new [ApiV1LaundrySlotsIdPutRequest] instance.
  ApiV1LaundrySlotsIdPutRequest({

     this.status,

     this.slotDate,

     this.slotTime,

     this.items,

     this.notes,
  });

  @JsonKey(
    
    name: r'status',
    required: false,
    includeIfNull: false,
  )


  final ApiV1LaundrySlotsIdPutRequestStatusEnum? status;



  @JsonKey(
    
    name: r'slotDate',
    required: false,
    includeIfNull: false,
  )


  final String? slotDate;



  @JsonKey(
    
    name: r'slotTime',
    required: false,
    includeIfNull: false,
  )


  final String? slotTime;



          // minimum: 1
  @JsonKey(
    
    name: r'items',
    required: false,
    includeIfNull: false,
  )


  final int? items;



  @JsonKey(
    
    name: r'notes',
    required: false,
    includeIfNull: false,
  )


  final String? notes;





    @override
    bool operator ==(Object other) => identical(this, other) || other is ApiV1LaundrySlotsIdPutRequest &&
      other.status == status &&
      other.slotDate == slotDate &&
      other.slotTime == slotTime &&
      other.items == items &&
      other.notes == notes;

    @override
    int get hashCode =>
        status.hashCode +
        slotDate.hashCode +
        slotTime.hashCode +
        items.hashCode +
        notes.hashCode;

  factory ApiV1LaundrySlotsIdPutRequest.fromJson(Map<String, dynamic> json) => _$ApiV1LaundrySlotsIdPutRequestFromJson(json);

  Map<String, dynamic> toJson() => _$ApiV1LaundrySlotsIdPutRequestToJson(this);

  @override
  String toString() {
    return toJson().toString();
  }

}


enum ApiV1LaundrySlotsIdPutRequestStatusEnum {
@JsonValue(r'booked')
booked(r'booked'),
@JsonValue(r'confirmed')
confirmed(r'confirmed'),
@JsonValue(r'completed')
completed(r'completed'),
@JsonValue(r'cancelled')
cancelled(r'cancelled');

const ApiV1LaundrySlotsIdPutRequestStatusEnum(this.value);

final String value;

@override
String toString() => value;
}


