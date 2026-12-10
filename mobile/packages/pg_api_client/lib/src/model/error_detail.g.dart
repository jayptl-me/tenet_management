// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'error_detail.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

ErrorDetail _$ErrorDetailFromJson(Map<String, dynamic> json) =>
    $checkedCreate('ErrorDetail', json, ($checkedConvert) {
      $checkKeys(json, requiredKeys: const ['code', 'message']);
      final val = ErrorDetail(
        code: $checkedConvert('code', (v) => v as String),
        message: $checkedConvert('message', (v) => v as String),
        requestId: $checkedConvert('requestId', (v) => v as String?),
        details: $checkedConvert(
          'details',
          (v) => (v as Map<String, dynamic>?)?.map(
            (k, e) => MapEntry(k, e as Object),
          ),
        ),
        debugMessage: $checkedConvert('debugMessage', (v) => v as String?),
        debugStack: $checkedConvert('debugStack', (v) => v as String?),
      );
      return val;
    });

Map<String, dynamic> _$ErrorDetailToJson(ErrorDetail instance) =>
    <String, dynamic>{
      'code': instance.code,
      'message': instance.message,
      'requestId': ?instance.requestId,
      'details': ?instance.details,
      'debugMessage': ?instance.debugMessage,
      'debugStack': ?instance.debugStack,
    };
