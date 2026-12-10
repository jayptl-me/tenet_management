//
// AUTO-GENERATED FILE, DO NOT MODIFY!
//

// ignore_for_file: unused_element
import 'package:json_annotation/json_annotation.dart';

part 'health_response.g.dart';


@JsonSerializable(
  checked: true,
  createToJson: true,
  disallowUnrecognizedKeys: false,
  explicitToJson: true,
)
class HealthResponse {
  /// Returns a new [HealthResponse] instance.
  HealthResponse({

    required  this.status,

    required  this.timestamp,

    required  this.mongodb,

    required  this.uptime,

    required  this.bunVersion,

    required  this.memory,
  });

  @JsonKey(
    
    name: r'status',
    required: true,
    includeIfNull: false,
  )


  final HealthResponseStatusEnum status;



  @JsonKey(
    
    name: r'timestamp',
    required: true,
    includeIfNull: false,
  )


  final DateTime timestamp;



  @JsonKey(
    
    name: r'mongodb',
    required: true,
    includeIfNull: false,
  )


  final HealthResponseMongodbEnum mongodb;



  @JsonKey(
    
    name: r'uptime',
    required: true,
    includeIfNull: false,
  )


  final num uptime;



  @JsonKey(
    
    name: r'bunVersion',
    required: true,
    includeIfNull: false,
  )


  final String bunVersion;



  @JsonKey(
    
    name: r'memory',
    required: true,
    includeIfNull: false,
  )


  final Map<String, num> memory;





    @override
    bool operator ==(Object other) => identical(this, other) || other is HealthResponse &&
      other.status == status &&
      other.timestamp == timestamp &&
      other.mongodb == mongodb &&
      other.uptime == uptime &&
      other.bunVersion == bunVersion &&
      other.memory == memory;

    @override
    int get hashCode =>
        status.hashCode +
        timestamp.hashCode +
        mongodb.hashCode +
        uptime.hashCode +
        bunVersion.hashCode +
        memory.hashCode;

  factory HealthResponse.fromJson(Map<String, dynamic> json) => _$HealthResponseFromJson(json);

  Map<String, dynamic> toJson() => _$HealthResponseToJson(this);

  @override
  String toString() {
    return toJson().toString();
  }

}


enum HealthResponseStatusEnum {
@JsonValue(r'ok')
ok(r'ok'),
@JsonValue(r'degraded')
degraded(r'degraded');

const HealthResponseStatusEnum(this.value);

final String value;

@override
String toString() => value;
}



enum HealthResponseMongodbEnum {
@JsonValue(r'connected')
connected(r'connected'),
@JsonValue(r'disconnected')
disconnected(r'disconnected');

const HealthResponseMongodbEnum(this.value);

final String value;

@override
String toString() => value;
}


