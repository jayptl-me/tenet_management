// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'api_v1_audit_logs_log_export_post_request.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

ApiV1AuditLogsLogExportPostRequest _$ApiV1AuditLogsLogExportPostRequestFromJson(
  Map<String, dynamic> json,
) => $checkedCreate('ApiV1AuditLogsLogExportPostRequest', json, (
  $checkedConvert,
) {
  $checkKeys(json, requiredKeys: const ['resource']);
  final val = ApiV1AuditLogsLogExportPostRequest(
    resource: $checkedConvert('resource', (v) => v as String),
    recordCount: $checkedConvert('recordCount', (v) => (v as num?)?.toInt()),
    format: $checkedConvert(
      'format',
      (v) => $enumDecodeNullable(
        _$ApiV1AuditLogsLogExportPostRequestFormatEnumEnumMap,
        v,
      ),
    ),
  );
  return val;
});

Map<String, dynamic> _$ApiV1AuditLogsLogExportPostRequestToJson(
  ApiV1AuditLogsLogExportPostRequest instance,
) => <String, dynamic>{
  'resource': instance.resource,
  'recordCount': ?instance.recordCount,
  'format':
      ?_$ApiV1AuditLogsLogExportPostRequestFormatEnumEnumMap[instance.format],
};

const _$ApiV1AuditLogsLogExportPostRequestFormatEnumEnumMap = {
  ApiV1AuditLogsLogExportPostRequestFormatEnum.csv: 'csv',
  ApiV1AuditLogsLogExportPostRequestFormatEnum.json: 'json',
};
