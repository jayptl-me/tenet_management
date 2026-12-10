//
// AUTO-GENERATED FILE, DO NOT MODIFY!
//

// ignore_for_file: unused_element
import 'package:json_annotation/json_annotation.dart';

part 'api_v1_invoices_generate_bulk_post_request.g.dart';


@JsonSerializable(
  checked: true,
  createToJson: true,
  disallowUnrecognizedKeys: false,
  explicitToJson: true,
)
class ApiV1InvoicesGenerateBulkPostRequest {
  /// Returns a new [ApiV1InvoicesGenerateBulkPostRequest] instance.
  ApiV1InvoicesGenerateBulkPostRequest({

    required  this.month,
  });

  @JsonKey(
    
    name: r'month',
    required: true,
    includeIfNull: false,
  )


  final String month;





    @override
    bool operator ==(Object other) => identical(this, other) || other is ApiV1InvoicesGenerateBulkPostRequest &&
      other.month == month;

    @override
    int get hashCode =>
        month.hashCode;

  factory ApiV1InvoicesGenerateBulkPostRequest.fromJson(Map<String, dynamic> json) => _$ApiV1InvoicesGenerateBulkPostRequestFromJson(json);

  Map<String, dynamic> toJson() => _$ApiV1InvoicesGenerateBulkPostRequestToJson(this);

  @override
  String toString() {
    return toJson().toString();
  }

}

