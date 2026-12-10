//
// AUTO-GENERATED FILE, DO NOT MODIFY!
//

// ignore_for_file: unused_element
import 'package:json_annotation/json_annotation.dart';

part 'api_v1_payments_id_void_post_request.g.dart';


@JsonSerializable(
  checked: true,
  createToJson: true,
  disallowUnrecognizedKeys: false,
  explicitToJson: true,
)
class ApiV1PaymentsIdVoidPostRequest {
  /// Returns a new [ApiV1PaymentsIdVoidPostRequest] instance.
  ApiV1PaymentsIdVoidPostRequest({

     this.notes,
  });

  @JsonKey(
    
    name: r'notes',
    required: false,
    includeIfNull: false,
  )


  final String? notes;





    @override
    bool operator ==(Object other) => identical(this, other) || other is ApiV1PaymentsIdVoidPostRequest &&
      other.notes == notes;

    @override
    int get hashCode =>
        notes.hashCode;

  factory ApiV1PaymentsIdVoidPostRequest.fromJson(Map<String, dynamic> json) => _$ApiV1PaymentsIdVoidPostRequestFromJson(json);

  Map<String, dynamic> toJson() => _$ApiV1PaymentsIdVoidPostRequestToJson(this);

  @override
  String toString() {
    return toJson().toString();
  }

}

