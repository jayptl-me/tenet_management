//
// AUTO-GENERATED FILE, DO NOT MODIFY!
//

// ignore_for_file: unused_element
import 'package:pg_api_client/src/model/api_v1_invoices_generate_single_post_request_line_items_inner.dart';
import 'package:json_annotation/json_annotation.dart';

part 'api_v1_invoices_id_put_request.g.dart';


@JsonSerializable(
  checked: true,
  createToJson: true,
  disallowUnrecognizedKeys: false,
  explicitToJson: true,
)
class ApiV1InvoicesIdPutRequest {
  /// Returns a new [ApiV1InvoicesIdPutRequest] instance.
  ApiV1InvoicesIdPutRequest({

     this.month,

     this.tenantId,

     this.rentAmount,

     this.electricityAmount,

     this.otherCharges,

     this.lineItems,

     this.status,

     this.dueDate,
  });

  @JsonKey(
    
    name: r'month',
    required: false,
    includeIfNull: false,
  )


  final String? month;



  @JsonKey(
    
    name: r'tenantId',
    required: false,
    includeIfNull: false,
  )


  final String? tenantId;



          // minimum: 0
  @JsonKey(
    
    name: r'rentAmount',
    required: false,
    includeIfNull: false,
  )


  final num? rentAmount;



          // minimum: 0
  @JsonKey(
    
    name: r'electricityAmount',
    required: false,
    includeIfNull: false,
  )


  final num? electricityAmount;



          // minimum: 0
  @JsonKey(
    
    name: r'otherCharges',
    required: false,
    includeIfNull: false,
  )


  final num? otherCharges;



  @JsonKey(
    
    name: r'lineItems',
    required: false,
    includeIfNull: false,
  )


  final List<ApiV1InvoicesGenerateSinglePostRequestLineItemsInner>? lineItems;



  @JsonKey(
    
    name: r'status',
    required: false,
    includeIfNull: false,
  )


  final ApiV1InvoicesIdPutRequestStatusEnum? status;



  @JsonKey(
    
    name: r'dueDate',
    required: false,
    includeIfNull: false,
  )


  final String? dueDate;





    @override
    bool operator ==(Object other) => identical(this, other) || other is ApiV1InvoicesIdPutRequest &&
      other.month == month &&
      other.tenantId == tenantId &&
      other.rentAmount == rentAmount &&
      other.electricityAmount == electricityAmount &&
      other.otherCharges == otherCharges &&
      other.lineItems == lineItems &&
      other.status == status &&
      other.dueDate == dueDate;

    @override
    int get hashCode =>
        month.hashCode +
        tenantId.hashCode +
        rentAmount.hashCode +
        electricityAmount.hashCode +
        otherCharges.hashCode +
        lineItems.hashCode +
        status.hashCode +
        dueDate.hashCode;

  factory ApiV1InvoicesIdPutRequest.fromJson(Map<String, dynamic> json) => _$ApiV1InvoicesIdPutRequestFromJson(json);

  Map<String, dynamic> toJson() => _$ApiV1InvoicesIdPutRequestToJson(this);

  @override
  String toString() {
    return toJson().toString();
  }

}


enum ApiV1InvoicesIdPutRequestStatusEnum {
@JsonValue(r'draft')
draft(r'draft'),
@JsonValue(r'sent')
sent(r'sent'),
@JsonValue(r'overdue')
overdue(r'overdue'),
@JsonValue(r'cancelled')
cancelled(r'cancelled');

const ApiV1InvoicesIdPutRequestStatusEnum(this.value);

final String value;

@override
String toString() => value;
}


