//
// AUTO-GENERATED FILE, DO NOT MODIFY!
//

// ignore_for_file: unused_element
import 'package:json_annotation/json_annotation.dart';

part 'pagination_meta.g.dart';


@JsonSerializable(
  checked: true,
  createToJson: true,
  disallowUnrecognizedKeys: false,
  explicitToJson: true,
)
class PaginationMeta {
  /// Returns a new [PaginationMeta] instance.
  PaginationMeta({

    required  this.total,

    required  this.page,

    required  this.limit,

    required  this.totalPages,
  });

          // minimum: 0
  @JsonKey(
    
    name: r'total',
    required: true,
    includeIfNull: false,
  )


  final int total;



  @JsonKey(
    
    name: r'page',
    required: true,
    includeIfNull: false,
  )


  final int page;



  @JsonKey(
    
    name: r'limit',
    required: true,
    includeIfNull: false,
  )


  final int limit;



          // minimum: 0
  @JsonKey(
    
    name: r'totalPages',
    required: true,
    includeIfNull: false,
  )


  final int totalPages;





    @override
    bool operator ==(Object other) => identical(this, other) || other is PaginationMeta &&
      other.total == total &&
      other.page == page &&
      other.limit == limit &&
      other.totalPages == totalPages;

    @override
    int get hashCode =>
        total.hashCode +
        page.hashCode +
        limit.hashCode +
        totalPages.hashCode;

  factory PaginationMeta.fromJson(Map<String, dynamic> json) => _$PaginationMetaFromJson(json);

  Map<String, dynamic> toJson() => _$PaginationMetaToJson(this);

  @override
  String toString() {
    return toJson().toString();
  }

}

