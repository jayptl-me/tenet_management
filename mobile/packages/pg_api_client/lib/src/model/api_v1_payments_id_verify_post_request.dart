//
// AUTO-GENERATED FILE, DO NOT MODIFY!
//

// ignore_for_file: unused_element
import 'package:json_annotation/json_annotation.dart';

part 'api_v1_payments_id_verify_post_request.g.dart';


@JsonSerializable(
  checked: true,
  createToJson: true,
  disallowUnrecognizedKeys: false,
  explicitToJson: true,
)
class ApiV1PaymentsIdVerifyPostRequest {
  /// Returns a new [ApiV1PaymentsIdVerifyPostRequest] instance.
  ApiV1PaymentsIdVerifyPostRequest({

    required  this.approved,

     this.notes,
  });

  @JsonKey(
    
    name: r'approved',
    required: true,
    includeIfNull: false,
  )


  final bool approved;



  @JsonKey(
    
    name: r'notes',
    required: false,
    includeIfNull: false,
  )


  final String? notes;





    @override
    bool operator ==(Object other) => identical(this, other) || other is ApiV1PaymentsIdVerifyPostRequest &&
      other.approved == approved &&
      other.notes == notes;

    @override
    int get hashCode =>
        approved.hashCode +
        notes.hashCode;

  factory ApiV1PaymentsIdVerifyPostRequest.fromJson(Map<String, dynamic> json) => _$ApiV1PaymentsIdVerifyPostRequestFromJson(json);

  Map<String, dynamic> toJson() => _$ApiV1PaymentsIdVerifyPostRequestToJson(this);

  @override
  String toString() {
    return toJson().toString();
  }

}

