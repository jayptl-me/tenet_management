// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'success_response.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

SuccessResponse _$SuccessResponseFromJson(Map<String, dynamic> json) =>
    $checkedCreate('SuccessResponse', json, ($checkedConvert) {
      $checkKeys(json, requiredKeys: const ['success']);
      final val = SuccessResponse(
        success: $checkedConvert('success', (v) => v as bool),
        data: $checkedConvert('data', (v) => v),
        message: $checkedConvert('message', (v) => v as String?),
      );
      return val;
    });

Map<String, dynamic> _$SuccessResponseToJson(SuccessResponse instance) =>
    <String, dynamic>{
      'success': instance.success,
      'data': ?instance.data,
      'message': ?instance.message,
    };
