// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'api_v1_washing_machines_post_request.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

ApiV1WashingMachinesPostRequest _$ApiV1WashingMachinesPostRequestFromJson(
  Map<String, dynamic> json,
) => $checkedCreate('ApiV1WashingMachinesPostRequest', json, ($checkedConvert) {
  $checkKeys(json, requiredKeys: const ['floorId', 'machineNumber']);
  final val = ApiV1WashingMachinesPostRequest(
    floorId: $checkedConvert('floorId', (v) => v as String),
    machineNumber: $checkedConvert('machineNumber', (v) => (v as num).toInt()),
    label: $checkedConvert('label', (v) => v as String?),
    status: $checkedConvert(
      'status',
      (v) => $enumDecodeNullable(
        _$ApiV1WashingMachinesPostRequestStatusEnumEnumMap,
        v,
      ),
    ),
    timerDuration: $checkedConvert(
      'timerDuration',
      (v) => (v as num?)?.toInt() ?? 50,
    ),
    notes: $checkedConvert('notes', (v) => v as String?),
  );
  return val;
});

Map<String, dynamic> _$ApiV1WashingMachinesPostRequestToJson(
  ApiV1WashingMachinesPostRequest instance,
) => <String, dynamic>{
  'floorId': instance.floorId,
  'machineNumber': instance.machineNumber,
  'label': ?instance.label,
  'status':
      ?_$ApiV1WashingMachinesPostRequestStatusEnumEnumMap[instance.status],
  'timerDuration': ?instance.timerDuration,
  'notes': ?instance.notes,
};

const _$ApiV1WashingMachinesPostRequestStatusEnumEnumMap = {
  ApiV1WashingMachinesPostRequestStatusEnum.available: 'available',
  ApiV1WashingMachinesPostRequestStatusEnum.underMaintenance:
      'under_maintenance',
  ApiV1WashingMachinesPostRequestStatusEnum.down: 'down',
};
