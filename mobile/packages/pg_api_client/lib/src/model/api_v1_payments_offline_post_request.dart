//
// AUTO-GENERATED FILE, DO NOT MODIFY!
//

// ignore_for_file: unused_element
import 'package:json_annotation/json_annotation.dart';

part 'api_v1_payments_offline_post_request.g.dart';


@JsonSerializable(
  checked: true,
  createToJson: true,
  disallowUnrecognizedKeys: false,
  explicitToJson: true,
)
class ApiV1PaymentsOfflinePostRequest {
  /// Returns a new [ApiV1PaymentsOfflinePostRequest] instance.
  ApiV1PaymentsOfflinePostRequest({

    required  this.tenantId,

    required  this.invoiceId,

    required  this.amount,

    required  this.method,

     this.type,

    required  this.paidAt,

     this.notes,
  });

  @JsonKey(
    
    name: r'tenantId',
    required: true,
    includeIfNull: false,
  )


  final String tenantId;



  @JsonKey(
    
    name: r'invoiceId',
    required: true,
    includeIfNull: false,
  )


  final String invoiceId;



          // minimum: 0.01
  @JsonKey(
    
    name: r'amount',
    required: true,
    includeIfNull: false,
  )


  final num amount;



  @JsonKey(
    
    name: r'method',
    required: true,
    includeIfNull: false,
  )


  final ApiV1PaymentsOfflinePostRequestMethodEnum method;



  @JsonKey(
    
    name: r'type',
    required: false,
    includeIfNull: false,
  )


  final ApiV1PaymentsOfflinePostRequestTypeEnum? type;



  @JsonKey(
    
    name: r'paidAt',
    required: true,
    includeIfNull: false,
  )


  final DateTime paidAt;



  @JsonKey(
    
    name: r'notes',
    required: false,
    includeIfNull: false,
  )


  final String? notes;





    @override
    bool operator ==(Object other) => identical(this, other) || other is ApiV1PaymentsOfflinePostRequest &&
      other.tenantId == tenantId &&
      other.invoiceId == invoiceId &&
      other.amount == amount &&
      other.method == method &&
      other.type == type &&
      other.paidAt == paidAt &&
      other.notes == notes;

    @override
    int get hashCode =>
        tenantId.hashCode +
        invoiceId.hashCode +
        amount.hashCode +
        method.hashCode +
        type.hashCode +
        paidAt.hashCode +
        notes.hashCode;

  factory ApiV1PaymentsOfflinePostRequest.fromJson(Map<String, dynamic> json) => _$ApiV1PaymentsOfflinePostRequestFromJson(json);

  Map<String, dynamic> toJson() => _$ApiV1PaymentsOfflinePostRequestToJson(this);

  @override
  String toString() {
    return toJson().toString();
  }

}


enum ApiV1PaymentsOfflinePostRequestMethodEnum {
@JsonValue(r'cash')
cash(r'cash'),
@JsonValue(r'bank_transfer')
bankTransfer(r'bank_transfer'),
@JsonValue(r'other')
other(r'other'),
@JsonValue(r'upi')
upi(r'upi');

const ApiV1PaymentsOfflinePostRequestMethodEnum(this.value);

final String value;

@override
String toString() => value;
}



enum ApiV1PaymentsOfflinePostRequestTypeEnum {
@JsonValue(r'rent')
rent(r'rent'),
@JsonValue(r'electricity')
electricity(r'electricity'),
@JsonValue(r'deposit')
deposit(r'deposit'),
@JsonValue(r'laundry')
laundry(r'laundry'),
@JsonValue(r'other')
other(r'other');

const ApiV1PaymentsOfflinePostRequestTypeEnum(this.value);

final String value;

@override
String toString() => value;
}


