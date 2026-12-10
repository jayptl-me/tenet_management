//
// AUTO-GENERATED FILE, DO NOT MODIFY!
//

// ignore_for_file: unused_element
import 'package:pg_api_client/src/model/api_v1_invoices_generate_single_post_request_line_items_inner.dart';
import 'package:json_annotation/json_annotation.dart';

part 'api_v1_invoices_generate_single_post_request.g.dart';


@JsonSerializable(
  checked: true,
  createToJson: true,
  disallowUnrecognizedKeys: false,
  explicitToJson: true,
)
class ApiV1InvoicesGenerateSinglePostRequest {
  /// Returns a new [ApiV1InvoicesGenerateSinglePostRequest] instance.
  ApiV1InvoicesGenerateSinglePostRequest({

    required  this.tenantId,

    required  this.month,

     this.lineItems,

     this.dueDate,
  });

  @JsonKey(
    
    name: r'tenantId',
    required: true,
    includeIfNull: false,
  )


  final String tenantId;



  @JsonKey(
    
    name: r'month',
    required: true,
    includeIfNull: false,
  )


  final String month;



  @JsonKey(
    
    name: r'lineItems',
    required: false,
    includeIfNull: false,
  )


  final List<ApiV1InvoicesGenerateSinglePostRequestLineItemsInner>? lineItems;



  @JsonKey(
    
    name: r'dueDate',
    required: false,
    includeIfNull: false,
  )


  final String? dueDate;





    @override
    bool operator ==(Object other) => identical(this, other) || other is ApiV1InvoicesGenerateSinglePostRequest &&
      other.tenantId == tenantId &&
      other.month == month &&
      other.lineItems == lineItems &&
      other.dueDate == dueDate;

    @override
    int get hashCode =>
        tenantId.hashCode +
        month.hashCode +
        lineItems.hashCode +
        dueDate.hashCode;

  factory ApiV1InvoicesGenerateSinglePostRequest.fromJson(Map<String, dynamic> json) => _$ApiV1InvoicesGenerateSinglePostRequestFromJson(json);

  Map<String, dynamic> toJson() => _$ApiV1InvoicesGenerateSinglePostRequestToJson(this);

  @override
  String toString() {
    return toJson().toString();
  }

}

