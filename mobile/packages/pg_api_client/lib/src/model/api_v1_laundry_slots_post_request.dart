//
// AUTO-GENERATED FILE, DO NOT MODIFY!
//

// ignore_for_file: unused_element
import 'package:json_annotation/json_annotation.dart';

part 'api_v1_laundry_slots_post_request.g.dart';


@JsonSerializable(
  checked: true,
  createToJson: true,
  disallowUnrecognizedKeys: false,
  explicitToJson: true,
)
class ApiV1LaundrySlotsPostRequest {
  /// Returns a new [ApiV1LaundrySlotsPostRequest] instance.
  ApiV1LaundrySlotsPostRequest({

    required  this.tenantId,

    required  this.slotDate,

    required  this.slotTime,

     this.items,

     this.notes,
  });

  @JsonKey(
    
    name: r'tenantId',
    required: true,
    includeIfNull: false,
  )


  final String tenantId;



  @JsonKey(
    
    name: r'slotDate',
    required: true,
    includeIfNull: false,
  )


  final String slotDate;



  @JsonKey(
    
    name: r'slotTime',
    required: true,
    includeIfNull: false,
  )


  final String slotTime;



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
    bool operator ==(Object other) => identical(this, other) || other is ApiV1LaundrySlotsPostRequest &&
      other.tenantId == tenantId &&
      other.slotDate == slotDate &&
      other.slotTime == slotTime &&
      other.items == items &&
      other.notes == notes;

    @override
    int get hashCode =>
        tenantId.hashCode +
        slotDate.hashCode +
        slotTime.hashCode +
        items.hashCode +
        notes.hashCode;

  factory ApiV1LaundrySlotsPostRequest.fromJson(Map<String, dynamic> json) => _$ApiV1LaundrySlotsPostRequestFromJson(json);

  Map<String, dynamic> toJson() => _$ApiV1LaundrySlotsPostRequestToJson(this);

  @override
  String toString() {
    return toJson().toString();
  }

}

