//
// AUTO-GENERATED FILE, DO NOT MODIFY!
//

// ignore_for_file: unused_element
import 'package:json_annotation/json_annotation.dart';

part 'api_v1_notifications_id_put_request.g.dart';


@JsonSerializable(
  checked: true,
  createToJson: true,
  disallowUnrecognizedKeys: false,
  explicitToJson: true,
)
class ApiV1NotificationsIdPutRequest {
  /// Returns a new [ApiV1NotificationsIdPutRequest] instance.
  ApiV1NotificationsIdPutRequest({

     this.title,

     this.body,

     this.type,

     this.targetType,

     this.targetIds,
  });

  @JsonKey(
    
    name: r'title',
    required: false,
    includeIfNull: false,
  )


  final String? title;



  @JsonKey(
    
    name: r'body',
    required: false,
    includeIfNull: false,
  )


  final String? body;



  @JsonKey(
    
    name: r'type',
    required: false,
    includeIfNull: false,
  )


  final ApiV1NotificationsIdPutRequestTypeEnum? type;



  @JsonKey(
    
    name: r'targetType',
    required: false,
    includeIfNull: false,
  )


  final ApiV1NotificationsIdPutRequestTargetTypeEnum? targetType;



  @JsonKey(
    
    name: r'targetIds',
    required: false,
    includeIfNull: false,
  )


  final List<String>? targetIds;





    @override
    bool operator ==(Object other) => identical(this, other) || other is ApiV1NotificationsIdPutRequest &&
      other.title == title &&
      other.body == body &&
      other.type == type &&
      other.targetType == targetType &&
      other.targetIds == targetIds;

    @override
    int get hashCode =>
        title.hashCode +
        body.hashCode +
        type.hashCode +
        targetType.hashCode +
        targetIds.hashCode;

  factory ApiV1NotificationsIdPutRequest.fromJson(Map<String, dynamic> json) => _$ApiV1NotificationsIdPutRequestFromJson(json);

  Map<String, dynamic> toJson() => _$ApiV1NotificationsIdPutRequestToJson(this);

  @override
  String toString() {
    return toJson().toString();
  }

}


enum ApiV1NotificationsIdPutRequestTypeEnum {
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
mealFeedback(r'meal_feedback');

const ApiV1NotificationsIdPutRequestTypeEnum(this.value);

final String value;

@override
String toString() => value;
}



enum ApiV1NotificationsIdPutRequestTargetTypeEnum {
@JsonValue(r'all')
all(r'all'),
@JsonValue(r'individual')
individual(r'individual'),
@JsonValue(r'room')
room(r'room'),
@JsonValue(r'floor')
floor(r'floor');

const ApiV1NotificationsIdPutRequestTargetTypeEnum(this.value);

final String value;

@override
String toString() => value;
}


