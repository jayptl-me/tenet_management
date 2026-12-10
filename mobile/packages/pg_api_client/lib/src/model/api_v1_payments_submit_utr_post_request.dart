//
// AUTO-GENERATED FILE, DO NOT MODIFY!
//

// ignore_for_file: unused_element
import 'package:json_annotation/json_annotation.dart';

part 'api_v1_payments_submit_utr_post_request.g.dart';


@JsonSerializable(
  checked: true,
  createToJson: true,
  disallowUnrecognizedKeys: false,
  explicitToJson: true,
)
class ApiV1PaymentsSubmitUtrPostRequest {
  /// Returns a new [ApiV1PaymentsSubmitUtrPostRequest] instance.
  ApiV1PaymentsSubmitUtrPostRequest({

    required  this.invoiceId,

    required  this.utrNumber,

     this.screenshotUrl,
  });

  @JsonKey(
    
    name: r'invoiceId',
    required: true,
    includeIfNull: false,
  )


  final String invoiceId;



  @JsonKey(
    
    name: r'utrNumber',
    required: true,
    includeIfNull: false,
  )


  final String utrNumber;



  @JsonKey(
    
    name: r'screenshotUrl',
    required: false,
    includeIfNull: false,
  )


  final String? screenshotUrl;





    @override
    bool operator ==(Object other) => identical(this, other) || other is ApiV1PaymentsSubmitUtrPostRequest &&
      other.invoiceId == invoiceId &&
      other.utrNumber == utrNumber &&
      other.screenshotUrl == screenshotUrl;

    @override
    int get hashCode =>
        invoiceId.hashCode +
        utrNumber.hashCode +
        screenshotUrl.hashCode;

  factory ApiV1PaymentsSubmitUtrPostRequest.fromJson(Map<String, dynamic> json) => _$ApiV1PaymentsSubmitUtrPostRequestFromJson(json);

  Map<String, dynamic> toJson() => _$ApiV1PaymentsSubmitUtrPostRequestToJson(this);

  @override
  String toString() {
    return toJson().toString();
  }

}

