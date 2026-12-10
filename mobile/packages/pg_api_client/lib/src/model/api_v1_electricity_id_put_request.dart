//
// AUTO-GENERATED FILE, DO NOT MODIFY!
//

// ignore_for_file: unused_element
import 'package:pg_api_client/src/model/api_v1_electricity_post_request_room_entries_inner.dart';
import 'package:json_annotation/json_annotation.dart';

part 'api_v1_electricity_id_put_request.g.dart';


@JsonSerializable(
  checked: true,
  createToJson: true,
  disallowUnrecognizedKeys: false,
  explicitToJson: true,
)
class ApiV1ElectricityIdPutRequest {
  /// Returns a new [ApiV1ElectricityIdPutRequest] instance.
  ApiV1ElectricityIdPutRequest({

     this.month,

     this.totalBillAmount,

     this.billImageUrl,

     this.varianceReason,

     this.roomEntries,

     this.notes,
  });

  @JsonKey(
    
    name: r'month',
    required: false,
    includeIfNull: false,
  )


  final String? month;



          // minimum: 0
  @JsonKey(
    
    name: r'totalBillAmount',
    required: false,
    includeIfNull: false,
  )


  final num? totalBillAmount;



  @JsonKey(
    
    name: r'billImageUrl',
    required: false,
    includeIfNull: false,
  )


  final String? billImageUrl;



  @JsonKey(
    
    name: r'varianceReason',
    required: false,
    includeIfNull: false,
  )


  final String? varianceReason;



  @JsonKey(
    
    name: r'roomEntries',
    required: false,
    includeIfNull: false,
  )


  final List<ApiV1ElectricityPostRequestRoomEntriesInner>? roomEntries;



  @JsonKey(
    
    name: r'notes',
    required: false,
    includeIfNull: false,
  )


  final String? notes;





    @override
    bool operator ==(Object other) => identical(this, other) || other is ApiV1ElectricityIdPutRequest &&
      other.month == month &&
      other.totalBillAmount == totalBillAmount &&
      other.billImageUrl == billImageUrl &&
      other.varianceReason == varianceReason &&
      other.roomEntries == roomEntries &&
      other.notes == notes;

    @override
    int get hashCode =>
        month.hashCode +
        totalBillAmount.hashCode +
        billImageUrl.hashCode +
        varianceReason.hashCode +
        roomEntries.hashCode +
        notes.hashCode;

  factory ApiV1ElectricityIdPutRequest.fromJson(Map<String, dynamic> json) => _$ApiV1ElectricityIdPutRequestFromJson(json);

  Map<String, dynamic> toJson() => _$ApiV1ElectricityIdPutRequestToJson(this);

  @override
  String toString() {
    return toJson().toString();
  }

}

