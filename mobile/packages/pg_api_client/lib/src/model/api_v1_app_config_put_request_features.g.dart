// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'api_v1_app_config_put_request_features.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

ApiV1AppConfigPutRequestFeatures _$ApiV1AppConfigPutRequestFeaturesFromJson(
  Map<String, dynamic> json,
) => $checkedCreate('ApiV1AppConfigPutRequestFeatures', json, (
  $checkedConvert,
) {
  final val = ApiV1AppConfigPutRequestFeatures(
    attendanceEnabled: $checkedConvert('attendanceEnabled', (v) => v as bool?),
    laundryEnabled: $checkedConvert('laundryEnabled', (v) => v as bool?),
    messFeedbackEnabled: $checkedConvert(
      'messFeedbackEnabled',
      (v) => v as bool?,
    ),
    visitorManagementEnabled: $checkedConvert(
      'visitorManagementEnabled',
      (v) => v as bool?,
    ),
    guardianPortalEnabled: $checkedConvert(
      'guardianPortalEnabled',
      (v) => v as bool?,
    ),
    noticeBoardEnabled: $checkedConvert(
      'noticeBoardEnabled',
      (v) => v as bool?,
    ),
    emergencyAlertsEnabled: $checkedConvert(
      'emergencyAlertsEnabled',
      (v) => v as bool?,
    ),
  );
  return val;
});

Map<String, dynamic> _$ApiV1AppConfigPutRequestFeaturesToJson(
  ApiV1AppConfigPutRequestFeatures instance,
) => <String, dynamic>{
  'attendanceEnabled': ?instance.attendanceEnabled,
  'laundryEnabled': ?instance.laundryEnabled,
  'messFeedbackEnabled': ?instance.messFeedbackEnabled,
  'visitorManagementEnabled': ?instance.visitorManagementEnabled,
  'guardianPortalEnabled': ?instance.guardianPortalEnabled,
  'noticeBoardEnabled': ?instance.noticeBoardEnabled,
  'emergencyAlertsEnabled': ?instance.emergencyAlertsEnabled,
};
