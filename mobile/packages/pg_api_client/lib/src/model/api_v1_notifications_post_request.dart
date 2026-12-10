//
// AUTO-GENERATED FILE, DO NOT MODIFY!
//

// ignore_for_file: unused_element
import 'package:json_annotation/json_annotation.dart';

part 'api_v1_notifications_post_request.g.dart';


@JsonSerializable(
  checked: true,
  createToJson: true,
  disallowUnrecognizedKeys: false,
  explicitToJson: true,
)
class ApiV1NotificationsPostRequest {
  /// Returns a new [ApiV1NotificationsPostRequest] instance.
  ApiV1NotificationsPostRequest({

    required  this.targetType,

     this.targetIds,

    required  this.title,

    required  this.body,

    required  this.type,

     this.data,

     this.sendPush = true,
  });

  @JsonKey(
    
    name: r'targetType',
    required: true,
    includeIfNull: false,
  )


  final ApiV1NotificationsPostRequestTargetTypeEnum targetType;



  @JsonKey(
    
    name: r'targetIds',
    required: false,
    includeIfNull: false,
  )


  final List<String>? targetIds;



  @JsonKey(
    
    name: r'title',
    required: true,
    includeIfNull: false,
  )


  final String title;



  @JsonKey(
    
    name: r'body',
    required: true,
    includeIfNull: false,
  )


  final String body;



  @JsonKey(
    
    name: r'type',
    required: true,
    includeIfNull: false,
  )


  final ApiV1NotificationsPostRequestTypeEnum type;



  @JsonKey(
    
    name: r'data',
    required: false,
    includeIfNull: false,
  )


  final Map<String, String>? data;



  @JsonKey(
    defaultValue: true,
    name: r'sendPush',
    required: false,
    includeIfNull: false,
  )


  final bool? sendPush;





    @override
    bool operator ==(Object other) => identical(this, other) || other is ApiV1NotificationsPostRequest &&
      other.targetType == targetType &&
      other.targetIds == targetIds &&
      other.title == title &&
      other.body == body &&
      other.type == type &&
      other.data == data &&
      other.sendPush == sendPush;

    @override
    int get hashCode =>
        targetType.hashCode +
        targetIds.hashCode +
        title.hashCode +
        body.hashCode +
        type.hashCode +
        data.hashCode +
        sendPush.hashCode;

  factory ApiV1NotificationsPostRequest.fromJson(Map<String, dynamic> json) => _$ApiV1NotificationsPostRequestFromJson(json);

  Map<String, dynamic> toJson() => _$ApiV1NotificationsPostRequestToJson(this);

  @override
  String toString() {
    return toJson().toString();
  }

}


enum ApiV1NotificationsPostRequestTargetTypeEnum {
@JsonValue(r'all')
all(r'all'),
@JsonValue(r'individual')
individual(r'individual'),
@JsonValue(r'room')
room(r'room'),
@JsonValue(r'floor')
floor(r'floor');

const ApiV1NotificationsPostRequestTargetTypeEnum(this.value);

final String value;

@override
String toString() => value;
}



enum ApiV1NotificationsPostRequestTypeEnum {
@JsonValue(r'payment_reminder')
paymentReminder(r'payment_reminder'),
@JsonValue(r'payment_verified')
paymentVerified(r'payment_verified'),
@JsonValue(r'complaint_update')
complaintUpdate(r'complaint_update'),
@JsonValue(r'announcement')
announcement(r'announcement'),
@JsonValue(r'service_update')
serviceUpdate(r'service_update'),
@JsonValue(r'electricity_bill')
electricityBill(r'electricity_bill'),
@JsonValue(r'welcome')
welcome(r'welcome'),
@JsonValue(r'emergency')
emergency(r'emergency'),
@JsonValue(r'meal_feedback')
mealFeedback(r'meal_feedback'),
@JsonValue(r'kyc_uploaded')
kycUploaded(r'kyc_uploaded');

const ApiV1NotificationsPostRequestTypeEnum(this.value);

final String value;

@override
String toString() => value;
}


