// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'api_v1_assets_id_put_request.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

ApiV1AssetsIdPutRequest _$ApiV1AssetsIdPutRequestFromJson(
  Map<String, dynamic> json,
) => $checkedCreate('ApiV1AssetsIdPutRequest', json, ($checkedConvert) {
  final val = ApiV1AssetsIdPutRequest(
    name: $checkedConvert('name', (v) => v as String?),
    category: $checkedConvert(
      'category',
      (v) =>
          $enumDecodeNullable(_$ApiV1AssetsIdPutRequestCategoryEnumEnumMap, v),
    ),
    location: $checkedConvert('location', (v) => v as String?),
    quantity: $checkedConvert('quantity', (v) => (v as num?)?.toInt()),
    lowStockThreshold: $checkedConvert(
      'lowStockThreshold',
      (v) => (v as num?)?.toInt() ?? 0,
    ),
    status: $checkedConvert(
      'status',
      (v) => $enumDecodeNullable(_$ApiV1AssetsIdPutRequestStatusEnumEnumMap, v),
    ),
    purchasedDate: $checkedConvert('purchasedDate', (v) => v as String?),
    lastServicedDate: $checkedConvert('lastServicedDate', (v) => v as String?),
    nextServiceDate: $checkedConvert('nextServiceDate', (v) => v as String?),
    notes: $checkedConvert('notes', (v) => v as String?),
    floorId: $checkedConvert('floorId', (v) => v as String?),
    roomId: $checkedConvert('roomId', (v) => v as String?),
  );
  return val;
});

Map<String, dynamic> _$ApiV1AssetsIdPutRequestToJson(
  ApiV1AssetsIdPutRequest instance,
) => <String, dynamic>{
  'name': ?instance.name,
  'category': ?_$ApiV1AssetsIdPutRequestCategoryEnumEnumMap[instance.category],
  'location': ?instance.location,
  'quantity': ?instance.quantity,
  'lowStockThreshold': ?instance.lowStockThreshold,
  'status': ?_$ApiV1AssetsIdPutRequestStatusEnumEnumMap[instance.status],
  'purchasedDate': ?instance.purchasedDate,
  'lastServicedDate': ?instance.lastServicedDate,
  'nextServiceDate': ?instance.nextServiceDate,
  'notes': ?instance.notes,
  'floorId': ?instance.floorId,
  'roomId': ?instance.roomId,
};

const _$ApiV1AssetsIdPutRequestCategoryEnumEnumMap = {
  ApiV1AssetsIdPutRequestCategoryEnum.furniture: 'furniture',
  ApiV1AssetsIdPutRequestCategoryEnum.appliance: 'appliance',
  ApiV1AssetsIdPutRequestCategoryEnum.electronics: 'electronics',
  ApiV1AssetsIdPutRequestCategoryEnum.cleaning: 'cleaning',
  ApiV1AssetsIdPutRequestCategoryEnum.other: 'other',
};

const _$ApiV1AssetsIdPutRequestStatusEnumEnumMap = {
  ApiV1AssetsIdPutRequestStatusEnum.available: 'available',
  ApiV1AssetsIdPutRequestStatusEnum.inUse: 'in_use',
  ApiV1AssetsIdPutRequestStatusEnum.underMaintenance: 'under_maintenance',
  ApiV1AssetsIdPutRequestStatusEnum.damaged: 'damaged',
  ApiV1AssetsIdPutRequestStatusEnum.retired: 'retired',
};
