// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'health_response.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

HealthResponse _$HealthResponseFromJson(
  Map<String, dynamic> json,
) => $checkedCreate('HealthResponse', json, ($checkedConvert) {
  $checkKeys(
    json,
    requiredKeys: const [
      'status',
      'timestamp',
      'mongodb',
      'uptime',
      'bunVersion',
      'memory',
    ],
  );
  final val = HealthResponse(
    status: $checkedConvert(
      'status',
      (v) => $enumDecode(_$HealthResponseStatusEnumEnumMap, v),
    ),
    timestamp: $checkedConvert('timestamp', (v) => DateTime.parse(v as String)),
    mongodb: $checkedConvert(
      'mongodb',
      (v) => $enumDecode(_$HealthResponseMongodbEnumEnumMap, v),
    ),
    uptime: $checkedConvert('uptime', (v) => v as num),
    bunVersion: $checkedConvert('bunVersion', (v) => v as String),
    memory: $checkedConvert('memory', (v) => Map<String, num>.from(v as Map)),
  );
  return val;
});

Map<String, dynamic> _$HealthResponseToJson(HealthResponse instance) =>
    <String, dynamic>{
      'status': _$HealthResponseStatusEnumEnumMap[instance.status]!,
      'timestamp': instance.timestamp.toIso8601String(),
      'mongodb': _$HealthResponseMongodbEnumEnumMap[instance.mongodb]!,
      'uptime': instance.uptime,
      'bunVersion': instance.bunVersion,
      'memory': instance.memory,
    };

const _$HealthResponseStatusEnumEnumMap = {
  HealthResponseStatusEnum.ok: 'ok',
  HealthResponseStatusEnum.degraded: 'degraded',
};

const _$HealthResponseMongodbEnumEnumMap = {
  HealthResponseMongodbEnum.connected: 'connected',
  HealthResponseMongodbEnum.disconnected: 'disconnected',
};
