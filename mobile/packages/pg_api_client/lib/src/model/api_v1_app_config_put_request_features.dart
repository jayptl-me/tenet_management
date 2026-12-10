//
// AUTO-GENERATED FILE, DO NOT MODIFY!
//

// ignore_for_file: unused_element
import 'package:json_annotation/json_annotation.dart';

part 'api_v1_app_config_put_request_features.g.dart';


@JsonSerializable(
  checked: true,
  createToJson: true,
  disallowUnrecognizedKeys: false,
  explicitToJson: true,
)
class ApiV1AppConfigPutRequestFeatures {
  /// Returns a new [ApiV1AppConfigPutRequestFeatures] instance.
  ApiV1AppConfigPutRequestFeatures({

     this.attendanceEnabled,

     this.laundryEnabled,

     this.messFeedbackEnabled,

     this.visitorManagementEnabled,

     this.guardianPortalEnabled,

     this.noticeBoardEnabled,

     this.emergencyAlertsEnabled,
  });

  @JsonKey(
    
    name: r'attendanceEnabled',
    required: false,
    includeIfNull: false,
  )


  final bool? attendanceEnabled;



  @JsonKey(
    
    name: r'laundryEnabled',
    required: false,
    includeIfNull: false,
  )


  final bool? laundryEnabled;



  @JsonKey(
    
    name: r'messFeedbackEnabled',
    required: false,
    includeIfNull: false,
  )


  final bool? messFeedbackEnabled;



  @JsonKey(
    
    name: r'visitorManagementEnabled',
    required: false,
    includeIfNull: false,
  )


  final bool? visitorManagementEnabled;



  @JsonKey(
    
    name: r'guardianPortalEnabled',
    required: false,
    includeIfNull: false,
  )


  final bool? guardianPortalEnabled;



  @JsonKey(
    
    name: r'noticeBoardEnabled',
    required: false,
    includeIfNull: false,
  )


  final bool? noticeBoardEnabled;



  @JsonKey(
    
    name: r'emergencyAlertsEnabled',
    required: false,
    includeIfNull: false,
  )


  final bool? emergencyAlertsEnabled;





    @override
    bool operator ==(Object other) => identical(this, other) || other is ApiV1AppConfigPutRequestFeatures &&
      other.attendanceEnabled == attendanceEnabled &&
      other.laundryEnabled == laundryEnabled &&
      other.messFeedbackEnabled == messFeedbackEnabled &&
      other.visitorManagementEnabled == visitorManagementEnabled &&
      other.guardianPortalEnabled == guardianPortalEnabled &&
      other.noticeBoardEnabled == noticeBoardEnabled &&
      other.emergencyAlertsEnabled == emergencyAlertsEnabled;

    @override
    int get hashCode =>
        attendanceEnabled.hashCode +
        laundryEnabled.hashCode +
        messFeedbackEnabled.hashCode +
        visitorManagementEnabled.hashCode +
        guardianPortalEnabled.hashCode +
        noticeBoardEnabled.hashCode +
        emergencyAlertsEnabled.hashCode;

  factory ApiV1AppConfigPutRequestFeatures.fromJson(Map<String, dynamic> json) => _$ApiV1AppConfigPutRequestFeaturesFromJson(json);

  Map<String, dynamic> toJson() => _$ApiV1AppConfigPutRequestFeaturesToJson(this);

  @override
  String toString() {
    return toJson().toString();
  }

}

