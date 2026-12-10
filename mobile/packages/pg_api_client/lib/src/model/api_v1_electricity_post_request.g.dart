// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'api_v1_electricity_post_request.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

ApiV1ElectricityPostRequest _$ApiV1ElectricityPostRequestFromJson(
  Map<String, dynamic> json,
) => $checkedCreate('ApiV1ElectricityPostRequest', json, ($checkedConvert) {
  $checkKeys(
    json,
    requiredKeys: const ['month', 'totalBillAmount', 'roomEntries'],
  );
  final val = ApiV1ElectricityPostRequest(
    month: $checkedConvert('month', (v) => v as String),
    totalBillAmount: $checkedConvert('totalBillAmount', (v) => v as num),
    billImageUrl: $checkedConvert('billImageUrl', (v) => v as String?),
    varianceReason: $checkedConvert('varianceReason', (v) => v as String?),
    roomEntries: $checkedConvert(
      'roomEntries',
      (v) => (v as List<dynamic>)
          .map(
            (e) => ApiV1ElectricityPostRequestRoomEntriesInner.fromJson(
              e as Map<String, dynamic>,
            ),
          )
          .toList(),
    ),
    notes: $checkedConvert('notes', (v) => v as String?),
  );
  return val;
});

Map<String, dynamic> _$ApiV1ElectricityPostRequestToJson(
  ApiV1ElectricityPostRequest instance,
) => <String, dynamic>{
  'month': instance.month,
  'totalBillAmount': instance.totalBillAmount,
  'billImageUrl': ?instance.billImageUrl,
  'varianceReason': ?instance.varianceReason,
  'roomEntries': instance.roomEntries.map((e) => e.toJson()).toList(),
  'notes': ?instance.notes,
};
