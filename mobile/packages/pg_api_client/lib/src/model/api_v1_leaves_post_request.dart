//
// AUTO-GENERATED FILE, DO NOT MODIFY!
//

// ignore_for_file: unused_element
import 'package:json_annotation/json_annotation.dart';

part 'api_v1_leaves_post_request.g.dart';


@JsonSerializable(
  checked: true,
  createToJson: true,
  disallowUnrecognizedKeys: false,
  explicitToJson: true,
)
class ApiV1LeavesPostRequest {
  /// Returns a new [ApiV1LeavesPostRequest] instance.
  ApiV1LeavesPostRequest({

    required  this.tenantId,

    required  this.fromDate,

    required  this.toDate,

    required  this.reason,
  });

  @JsonKey(
    
    name: r'tenantId',
    required: true,
    includeIfNull: false,
  )


  final String tenantId;



  @JsonKey(
    
    name: r'fromDate',
    required: true,
    includeIfNull: false,
  )


  final String fromDate;



  @JsonKey(
    
    name: r'toDate',
    required: true,
    includeIfNull: false,
  )


  final String toDate;



  @JsonKey(
    
    name: r'reason',
    required: true,
    includeIfNull: false,
  )


  final String reason;





    @override
    bool operator ==(Object other) => identical(this, other) || other is ApiV1LeavesPostRequest &&
      other.tenantId == tenantId &&
      other.fromDate == fromDate &&
      other.toDate == toDate &&
      other.reason == reason;

    @override
    int get hashCode =>
        tenantId.hashCode +
        fromDate.hashCode +
        toDate.hashCode +
        reason.hashCode;

  factory ApiV1LeavesPostRequest.fromJson(Map<String, dynamic> json) => _$ApiV1LeavesPostRequestFromJson(json);

  Map<String, dynamic> toJson() => _$ApiV1LeavesPostRequestToJson(this);

  @override
  String toString() {
    return toJson().toString();
  }

}

