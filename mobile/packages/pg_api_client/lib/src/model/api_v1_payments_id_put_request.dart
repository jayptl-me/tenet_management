//
// AUTO-GENERATED FILE, DO NOT MODIFY!
//

// ignore_for_file: unused_element
import 'package:json_annotation/json_annotation.dart';

part 'api_v1_payments_id_put_request.g.dart';


@JsonSerializable(
  checked: true,
  createToJson: true,
  disallowUnrecognizedKeys: false,
  explicitToJson: true,
)
class ApiV1PaymentsIdPutRequest {
  /// Returns a new [ApiV1PaymentsIdPutRequest] instance.
  ApiV1PaymentsIdPutRequest({

     this.amount,

     this.method,

     this.type,

     this.status,

     this.notes,
  });

          // minimum: 0.01
  @JsonKey(
    
    name: r'amount',
    required: false,
    includeIfNull: false,
  )


  final num? amount;



  @JsonKey(
    
    name: r'method',
    required: false,
    includeIfNull: false,
  )


  final ApiV1PaymentsIdPutRequestMethodEnum? method;



  @JsonKey(
    
    name: r'type',
    required: false,
    includeIfNull: false,
  )


  final ApiV1PaymentsIdPutRequestTypeEnum? type;



  @JsonKey(
    
    name: r'status',
    required: false,
    includeIfNull: false,
  )


  final ApiV1PaymentsIdPutRequestStatusEnum? status;



  @JsonKey(
    
    name: r'notes',
    required: false,
    includeIfNull: false,
  )


  final String? notes;





    @override
    bool operator ==(Object other) => identical(this, other) || other is ApiV1PaymentsIdPutRequest &&
      other.amount == amount &&
      other.method == method &&
      other.type == type &&
      other.status == status &&
      other.notes == notes;

    @override
    int get hashCode =>
        amount.hashCode +
        method.hashCode +
        type.hashCode +
        status.hashCode +
        notes.hashCode;

  factory ApiV1PaymentsIdPutRequest.fromJson(Map<String, dynamic> json) => _$ApiV1PaymentsIdPutRequestFromJson(json);

  Map<String, dynamic> toJson() => _$ApiV1PaymentsIdPutRequestToJson(this);

  @override
  String toString() {
    return toJson().toString();
  }

}


enum ApiV1PaymentsIdPutRequestMethodEnum {
@JsonValue(r'upi')
upi(r'upi'),
@JsonValue(r'cash')
cash(r'cash'),
@JsonValue(r'bank_transfer')
bankTransfer(r'bank_transfer'),
@JsonValue(r'other')
other(r'other');

const ApiV1PaymentsIdPutRequestMethodEnum(this.value);

final String value;

@override
String toString() => value;
}



enum ApiV1PaymentsIdPutRequestTypeEnum {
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

const ApiV1PaymentsIdPutRequestTypeEnum(this.value);

final String value;

@override
String toString() => value;
}



enum ApiV1PaymentsIdPutRequestStatusEnum {
@JsonValue(r'pending')
pending(r'pending'),
@JsonValue(r'pending_verification')
pendingVerification(r'pending_verification'),
@JsonValue(r'overdue')
overdue(r'overdue'),
@JsonValue(r'cancelled')
cancelled(r'cancelled');

const ApiV1PaymentsIdPutRequestStatusEnum(this.value);

final String value;

@override
String toString() => value;
}


