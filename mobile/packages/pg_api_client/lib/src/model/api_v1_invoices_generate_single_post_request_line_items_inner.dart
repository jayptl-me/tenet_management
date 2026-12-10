//
// AUTO-GENERATED FILE, DO NOT MODIFY!
//

// ignore_for_file: unused_element
import 'package:json_annotation/json_annotation.dart';

part 'api_v1_invoices_generate_single_post_request_line_items_inner.g.dart';


@JsonSerializable(
  checked: true,
  createToJson: true,
  disallowUnrecognizedKeys: false,
  explicitToJson: true,
)
class ApiV1InvoicesGenerateSinglePostRequestLineItemsInner {
  /// Returns a new [ApiV1InvoicesGenerateSinglePostRequestLineItemsInner] instance.
  ApiV1InvoicesGenerateSinglePostRequestLineItemsInner({

    required  this.description,

    required  this.amount,
  });

  @JsonKey(
    
    name: r'description',
    required: true,
    includeIfNull: false,
  )


  final String description;



          // minimum: 0
  @JsonKey(
    
    name: r'amount',
    required: true,
    includeIfNull: false,
  )


  final num amount;





    @override
    bool operator ==(Object other) => identical(this, other) || other is ApiV1InvoicesGenerateSinglePostRequestLineItemsInner &&
      other.description == description &&
      other.amount == amount;

    @override
    int get hashCode =>
        description.hashCode +
        amount.hashCode;

  factory ApiV1InvoicesGenerateSinglePostRequestLineItemsInner.fromJson(Map<String, dynamic> json) => _$ApiV1InvoicesGenerateSinglePostRequestLineItemsInnerFromJson(json);

  Map<String, dynamic> toJson() => _$ApiV1InvoicesGenerateSinglePostRequestLineItemsInnerToJson(this);

  @override
  String toString() {
    return toJson().toString();
  }

}

