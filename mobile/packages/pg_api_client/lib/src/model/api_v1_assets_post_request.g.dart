// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'api_v1_assets_post_request.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

ApiV1AssetsPostRequest _$ApiV1AssetsPostRequestFromJson(
  Map<String, dynamic> json,
) => $checkedCreate('ApiV1AssetsPostRequest', json, ($checkedConvert) {
  $checkKeys(
    json,
    requiredKeys: const ['name', 'category', 'location', 'quantity'],
  );
  final val = ApiV1AssetsPostRequest(
    name: $checkedConvert('name', (v) => v as String),
    category: $checkedConvert(
      'category',
      (v) => $enumDecode(_$ApiV1AssetsPostRequestCategoryEnumEnumMap, v),
    ),
    location: $checkedConvert('location', (v) => v as String),
    quantity: $checkedConvert('quantity', (v) => (v as num).toInt()),
    lowStockThreshold: $checkedConvert(
      'lowStockThreshold',
      (v) => (v as num?)?.toInt() ?? 0,
    ),
    status: $checkedConvert(
      'status',
      (v) => $enumDecodeNullable(_$ApiV1AssetsPostRequestStatusEnumEnumMap, v),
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

Map<String, dynamic> _$ApiV1AssetsPostRequestToJson(
  ApiV1AssetsPostRequest instance,
) => <String, dynamic>{
  'name': instance.name,
  'category': _$ApiV1AssetsPostRequestCategoryEnumEnumMap[instance.category]!,
  'location': instance.location,
  'quantity': instance.quantity,
  'lowStockThreshold': ?instance.lowStockThreshold,
  'status': ?_$ApiV1AssetsPostRequestStatusEnumEnumMap[instance.status],
  'purchasedDate': ?instance.purchasedDate,
  'lastServicedDate': ?instance.lastServicedDate,
  'nextServiceDate': ?instance.nextServiceDate,
  'notes': ?instance.notes,
  'floorId': ?instance.floorId,
  'roomId': ?instance.roomId,
};

const _$ApiV1AssetsPostRequestCategoryEnumEnumMap = {
  ApiV1AssetsPostRequestCategoryEnum.furniture: 'furniture',
  ApiV1AssetsPostRequestCategoryEnum.appliance: 'appliance',
  ApiV1AssetsPostRequestCategoryEnum.electronics: 'electronics',
  ApiV1AssetsPostRequestCategoryEnum.cleaning: 'cleaning',
  ApiV1AssetsPostRequestCategoryEnum.other: 'other',
};

const _$ApiV1AssetsPostRequestStatusEnumEnumMap = {
  ApiV1AssetsPostRequestStatusEnum.available: 'available',
  ApiV1AssetsPostRequestStatusEnum.inUse: 'in_use',
  ApiV1AssetsPostRequestStatusEnum.underMaintenance: 'under_maintenance',
  ApiV1AssetsPostRequestStatusEnum.damaged: 'damaged',
  ApiV1AssetsPostRequestStatusEnum.retired: 'retired',
};
