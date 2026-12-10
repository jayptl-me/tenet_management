//
// AUTO-GENERATED FILE, DO NOT MODIFY!
//

// ignore_for_file: unused_element
import 'package:json_annotation/json_annotation.dart';

part 'api_v1_electricity_post_request_room_entries_inner.g.dart';


@JsonSerializable(
  checked: true,
  createToJson: true,
  disallowUnrecognizedKeys: false,
  explicitToJson: true,
)
class ApiV1ElectricityPostRequestRoomEntriesInner {
  /// Returns a new [ApiV1ElectricityPostRequestRoomEntriesInner] instance.
  ApiV1ElectricityPostRequestRoomEntriesInner({

    required  this.roomId,

    required  this.previousReading,

    required  this.currentReading,

    required  this.ratePerUnit,
  });

  @JsonKey(
    
    name: r'roomId',
    required: true,
    includeIfNull: false,
  )


  final String roomId;



          // minimum: 0
  @JsonKey(
    
    name: r'previousReading',
    required: true,
    includeIfNull: false,
  )


  final num previousReading;



          // minimum: 0
  @JsonKey(
    
    name: r'currentReading',
    required: true,
    includeIfNull: false,
  )


  final num currentReading;



          // minimum: 0
  @JsonKey(
    
    name: r'ratePerUnit',
    required: true,
    includeIfNull: false,
  )


  final num ratePerUnit;





    @override
    bool operator ==(Object other) => identical(this, other) || other is ApiV1ElectricityPostRequestRoomEntriesInner &&
      other.roomId == roomId &&
      other.previousReading == previousReading &&
      other.currentReading == currentReading &&
      other.ratePerUnit == ratePerUnit;

    @override
    int get hashCode =>
        roomId.hashCode +
        previousReading.hashCode +
        currentReading.hashCode +
        ratePerUnit.hashCode;

  factory ApiV1ElectricityPostRequestRoomEntriesInner.fromJson(Map<String, dynamic> json) => _$ApiV1ElectricityPostRequestRoomEntriesInnerFromJson(json);

  Map<String, dynamic> toJson() => _$ApiV1ElectricityPostRequestRoomEntriesInnerToJson(this);

  @override
  String toString() {
    return toJson().toString();
  }

}

