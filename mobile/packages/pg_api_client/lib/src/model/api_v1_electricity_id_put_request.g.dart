// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'api_v1_electricity_id_put_request.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

ApiV1ElectricityIdPutRequest _$ApiV1ElectricityIdPutRequestFromJson(
  Map<String, dynamic> json,
) => $checkedCreate('ApiV1ElectricityIdPutRequest', json, ($checkedConvert) {
  final val = ApiV1ElectricityIdPutRequest(
    month: $checkedConvert('month', (v) => v as String?),
    totalBillAmount: $checkedConvert('totalBillAmount', (v) => v as num?),
    billImageUrl: $checkedConvert('billImageUrl', (v) => v as String?),
    varianceReason: $checkedConvert('varianceReason', (v) => v as String?),
    roomEntries: $checkedConvert(
      'roomEntries',
      (v) => (v as List<dynamic>?)
          ?.map(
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

Map<String, dynamic> _$ApiV1ElectricityIdPutRequestToJson(
  ApiV1ElectricityIdPutRequest instance,
) => <String, dynamic>{
  'month': ?instance.month,
  'totalBillAmount': ?instance.totalBillAmount,
  'billImageUrl': ?instance.billImageUrl,
  'varianceReason': ?instance.varianceReason,
  'roomEntries': ?instance.roomEntries?.map((e) => e.toJson()).toList(),
  'notes': ?instance.notes,
};
