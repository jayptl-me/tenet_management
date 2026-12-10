//
// AUTO-GENERATED FILE, DO NOT MODIFY!
//

// ignore_for_file: unused_element
import 'package:json_annotation/json_annotation.dart';

part 'api_v1_payments_verify_utr_payment_id_post_request.g.dart';


@JsonSerializable(
  checked: true,
  createToJson: true,
  disallowUnrecognizedKeys: false,
  explicitToJson: true,
)
class ApiV1PaymentsVerifyUtrPaymentIdPostRequest {
  /// Returns a new [ApiV1PaymentsVerifyUtrPaymentIdPostRequest] instance.
  ApiV1PaymentsVerifyUtrPaymentIdPostRequest({

    required  this.status,

     this.notes,
  });

  @JsonKey(
    
    name: r'status',
    required: true,
    includeIfNull: false,
  )


  final ApiV1PaymentsVerifyUtrPaymentIdPostRequestStatusEnum status;



  @JsonKey(
    
    name: r'notes',
    required: false,
    includeIfNull: false,
  )


  final String? notes;





    @override
    bool operator ==(Object other) => identical(this, other) || other is ApiV1PaymentsVerifyUtrPaymentIdPostRequest &&
      other.status == status &&
      other.notes == notes;

    @override
    int get hashCode =>
        status.hashCode +
        notes.hashCode;

  factory ApiV1PaymentsVerifyUtrPaymentIdPostRequest.fromJson(Map<String, dynamic> json) => _$ApiV1PaymentsVerifyUtrPaymentIdPostRequestFromJson(json);

  Map<String, dynamic> toJson() => _$ApiV1PaymentsVerifyUtrPaymentIdPostRequestToJson(this);

  @override
  String toString() {
    return toJson().toString();
  }

}


enum ApiV1PaymentsVerifyUtrPaymentIdPostRequestStatusEnum {
@JsonValue(r'paid')
paid(r'paid'),
@JsonValue(r'rejected')
rejected(r'rejected');

const ApiV1PaymentsVerifyUtrPaymentIdPostRequestStatusEnum(this.value);

final String value;

@override
String toString() => value;
}


