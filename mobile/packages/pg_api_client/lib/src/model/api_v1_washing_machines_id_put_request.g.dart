// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'api_v1_washing_machines_id_put_request.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

ApiV1WashingMachinesIdPutRequest _$ApiV1WashingMachinesIdPutRequestFromJson(
  Map<String, dynamic> json,
) =>
    $checkedCreate('ApiV1WashingMachinesIdPutRequest', json, ($checkedConvert) {
      final val = ApiV1WashingMachinesIdPutRequest(
        label: $checkedConvert('label', (v) => v as String?),
        machineNumber: $checkedConvert(
          'machineNumber',
          (v) => (v as num?)?.toInt(),
        ),
        status: $checkedConvert(
          'status',
          (v) => $enumDecodeNullable(
            _$ApiV1WashingMachinesIdPutRequestStatusEnumEnumMap,
            v,
          ),
        ),
        timerDuration: $checkedConvert(
          'timerDuration',
          (v) => (v as num?)?.toInt(),
        ),
        notes: $checkedConvert('notes', (v) => v as String?),
      );
      return val;
    });

Map<String, dynamic> _$ApiV1WashingMachinesIdPutRequestToJson(
  ApiV1WashingMachinesIdPutRequest instance,
) => <String, dynamic>{
  'label': ?instance.label,
  'machineNumber': ?instance.machineNumber,
  'status':
      ?_$ApiV1WashingMachinesIdPutRequestStatusEnumEnumMap[instance.status],
  'timerDuration': ?instance.timerDuration,
  'notes': ?instance.notes,
};

const _$ApiV1WashingMachinesIdPutRequestStatusEnumEnumMap = {
  ApiV1WashingMachinesIdPutRequestStatusEnum.available: 'available',
  ApiV1WashingMachinesIdPutRequestStatusEnum.underMaintenance:
      'under_maintenance',
  ApiV1WashingMachinesIdPutRequestStatusEnum.down: 'down',
};
