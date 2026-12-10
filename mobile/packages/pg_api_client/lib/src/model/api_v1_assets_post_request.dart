//
// AUTO-GENERATED FILE, DO NOT MODIFY!
//

// ignore_for_file: unused_element
import 'package:json_annotation/json_annotation.dart';

part 'api_v1_assets_post_request.g.dart';


@JsonSerializable(
  checked: true,
  createToJson: true,
  disallowUnrecognizedKeys: false,
  explicitToJson: true,
)
class ApiV1AssetsPostRequest {
  /// Returns a new [ApiV1AssetsPostRequest] instance.
  ApiV1AssetsPostRequest({

    required  this.name,

    required  this.category,

    required  this.location,

    required  this.quantity,

     this.lowStockThreshold = 0,

     this.status,

     this.purchasedDate,

     this.lastServicedDate,

     this.nextServiceDate,

     this.notes,

     this.floorId,

     this.roomId,
  });

  @JsonKey(
    
    name: r'name',
    required: true,
    includeIfNull: false,
  )


  final String name;



  @JsonKey(
    
    name: r'category',
    required: true,
    includeIfNull: false,
  )


  final ApiV1AssetsPostRequestCategoryEnum category;



  @JsonKey(
    
    name: r'location',
    required: true,
    includeIfNull: false,
  )


  final String location;



          // minimum: 0
  @JsonKey(
    
    name: r'quantity',
    required: true,
    includeIfNull: false,
  )


  final int quantity;



          // minimum: 0
  @JsonKey(
    defaultValue: 0,
    name: r'lowStockThreshold',
    required: false,
    includeIfNull: false,
  )


  final int? lowStockThreshold;



  @JsonKey(
    
    name: r'status',
    required: false,
    includeIfNull: false,
  )


  final ApiV1AssetsPostRequestStatusEnum? status;



  @JsonKey(
    
    name: r'purchasedDate',
    required: false,
    includeIfNull: false,
  )


  final String? purchasedDate;



  @JsonKey(
    
    name: r'lastServicedDate',
    required: false,
    includeIfNull: false,
  )


  final String? lastServicedDate;



  @JsonKey(
    
    name: r'nextServiceDate',
    required: false,
    includeIfNull: false,
  )


  final String? nextServiceDate;



  @JsonKey(
    
    name: r'notes',
    required: false,
    includeIfNull: false,
  )


  final String? notes;



  @JsonKey(
    
    name: r'floorId',
    required: false,
    includeIfNull: false,
  )


  final String? floorId;



  @JsonKey(
    
    name: r'roomId',
    required: false,
    includeIfNull: false,
  )


  final String? roomId;





    @override
    bool operator ==(Object other) => identical(this, other) || other is ApiV1AssetsPostRequest &&
      other.name == name &&
      other.category == category &&
      other.location == location &&
      other.quantity == quantity &&
      other.lowStockThreshold == lowStockThreshold &&
      other.status == status &&
      other.purchasedDate == purchasedDate &&
      other.lastServicedDate == lastServicedDate &&
      other.nextServiceDate == nextServiceDate &&
      other.notes == notes &&
      other.floorId == floorId &&
      other.roomId == roomId;

    @override
    int get hashCode =>
        name.hashCode +
        category.hashCode +
        location.hashCode +
        quantity.hashCode +
        lowStockThreshold.hashCode +
        status.hashCode +
        purchasedDate.hashCode +
        lastServicedDate.hashCode +
        nextServiceDate.hashCode +
        notes.hashCode +
        floorId.hashCode +
        roomId.hashCode;

  factory ApiV1AssetsPostRequest.fromJson(Map<String, dynamic> json) => _$ApiV1AssetsPostRequestFromJson(json);

  Map<String, dynamic> toJson() => _$ApiV1AssetsPostRequestToJson(this);

  @override
  String toString() {
    return toJson().toString();
  }

}


enum ApiV1AssetsPostRequestCategoryEnum {
@JsonValue(r'furniture')
furniture(r'furniture'),
@JsonValue(r'appliance')
appliance(r'appliance'),
@JsonValue(r'electronics')
electronics(r'electronics'),
@JsonValue(r'cleaning')
cleaning(r'cleaning'),
@JsonValue(r'other')
other(r'other');

const ApiV1AssetsPostRequestCategoryEnum(this.value);

final String value;

@override
String toString() => value;
}



enum ApiV1AssetsPostRequestStatusEnum {
@JsonValue(r'available')
available(r'available'),
@JsonValue(r'in_use')
inUse(r'in_use'),
@JsonValue(r'under_maintenance')
underMaintenance(r'under_maintenance'),
@JsonValue(r'damaged')
damaged(r'damaged'),
@JsonValue(r'retired')
retired(r'retired');

const ApiV1AssetsPostRequestStatusEnum(this.value);

final String value;

@override
String toString() => value;
}


