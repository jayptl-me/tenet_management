//
// AUTO-GENERATED FILE, DO NOT MODIFY!
//

// ignore_for_file: unused_element
import 'package:json_annotation/json_annotation.dart';

part 'api_v1_leaves_id_reject_put_request.g.dart';


@JsonSerializable(
  checked: true,
  createToJson: true,
  disallowUnrecognizedKeys: false,
  explicitToJson: true,
)
class ApiV1LeavesIdRejectPutRequest {
  /// Returns a new [ApiV1LeavesIdRejectPutRequest] instance.
  ApiV1LeavesIdRejectPutRequest({

     this.adminNotes,
  });

  @JsonKey(
    
    name: r'adminNotes',
    required: false,
    includeIfNull: false,
  )


  final String? adminNotes;





    @override
    bool operator ==(Object other) => identical(this, other) || other is ApiV1LeavesIdRejectPutRequest &&
      other.adminNotes == adminNotes;

    @override
    int get hashCode =>
        adminNotes.hashCode;

  factory ApiV1LeavesIdRejectPutRequest.fromJson(Map<String, dynamic> json) => _$ApiV1LeavesIdRejectPutRequestFromJson(json);

  Map<String, dynamic> toJson() => _$ApiV1LeavesIdRejectPutRequestToJson(this);

  @override
  String toString() {
    return toJson().toString();
  }

}

