// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'api_v1_notifications_id_put_request.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

ApiV1NotificationsIdPutRequest _$ApiV1NotificationsIdPutRequestFromJson(
  Map<String, dynamic> json,
) => $checkedCreate('ApiV1NotificationsIdPutRequest', json, ($checkedConvert) {
  final val = ApiV1NotificationsIdPutRequest(
    title: $checkedConvert('title', (v) => v as String?),
    body: $checkedConvert('body', (v) => v as String?),
    type: $checkedConvert(
      'type',
      (v) => $enumDecodeNullable(
        _$ApiV1NotificationsIdPutRequestTypeEnumEnumMap,
        v,
      ),
    ),
    targetType: $checkedConvert(
      'targetType',
      (v) => $enumDecodeNullable(
        _$ApiV1NotificationsIdPutRequestTargetTypeEnumEnumMap,
        v,
      ),
    ),
    targetIds: $checkedConvert(
      'targetIds',
      (v) => (v as List<dynamic>?)?.map((e) => e as String).toList(),
    ),
  );
  return val;
});

Map<String, dynamic> _$ApiV1NotificationsIdPutRequestToJson(
  ApiV1NotificationsIdPutRequest instance,
) => <String, dynamic>{
  'title': ?instance.title,
  'body': ?instance.body,
  'type': ?_$ApiV1NotificationsIdPutRequestTypeEnumEnumMap[instance.type],
  'targetType':
      ?_$ApiV1NotificationsIdPutRequestTargetTypeEnumEnumMap[instance
          .targetType],
  'targetIds': ?instance.targetIds,
};

const _$ApiV1NotificationsIdPutRequestTypeEnumEnumMap = {
  ApiV1NotificationsIdPutRequestTypeEnum.paymentReminder: 'payment_reminder',
  ApiV1NotificationsIdPutRequestTypeEnum.paymentVerified: 'payment_verified',
  ApiV1NotificationsIdPutRequestTypeEnum.complaintUpdate: 'complaint_update',
  ApiV1NotificationsIdPutRequestTypeEnum.announcement: 'announcement',
  ApiV1NotificationsIdPutRequestTypeEnum.serviceUpdate: 'service_update',
  ApiV1NotificationsIdPutRequestTypeEnum.electricityBill: 'electricity_bill',
  ApiV1NotificationsIdPutRequestTypeEnum.welcome: 'welcome',
  ApiV1NotificationsIdPutRequestTypeEnum.emergency: 'emergency',
  ApiV1NotificationsIdPutRequestTypeEnum.mealFeedback: 'meal_feedback',
};

const _$ApiV1NotificationsIdPutRequestTargetTypeEnumEnumMap = {
  ApiV1NotificationsIdPutRequestTargetTypeEnum.all: 'all',
  ApiV1NotificationsIdPutRequestTargetTypeEnum.individual: 'individual',
  ApiV1NotificationsIdPutRequestTargetTypeEnum.room: 'room',
  ApiV1NotificationsIdPutRequestTargetTypeEnum.floor: 'floor',
};
