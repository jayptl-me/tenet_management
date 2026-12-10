// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'paginated_response.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

PaginatedResponse _$PaginatedResponseFromJson(Map<String, dynamic> json) =>
    $checkedCreate('PaginatedResponse', json, ($checkedConvert) {
      $checkKeys(json, requiredKeys: const ['success', 'data', 'meta']);
      final val = PaginatedResponse(
        success: $checkedConvert('success', (v) => v as bool),
        data: $checkedConvert(
          'data',
          (v) => (v as List<dynamic>).map((e) => e as Object).toList(),
        ),
        meta: $checkedConvert(
          'meta',
          (v) => PaginationMeta.fromJson(v as Map<String, dynamic>),
        ),
      );
      return val;
    });

Map<String, dynamic> _$PaginatedResponseToJson(PaginatedResponse instance) =>
    <String, dynamic>{
      'success': instance.success,
      'data': instance.data,
      'meta': instance.meta.toJson(),
    };
