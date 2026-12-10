// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'api_v1_notifications_post_request.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

ApiV1NotificationsPostRequest _$ApiV1NotificationsPostRequestFromJson(
  Map<String, dynamic> json,
) => $checkedCreate('ApiV1NotificationsPostRequest', json, ($checkedConvert) {
  $checkKeys(json, requiredKeys: const ['targetType', 'title', 'body', 'type']);
  final val = ApiV1NotificationsPostRequest(
    targetType: $checkedConvert(
      'targetType',
      (v) =>
          $enumDecode(_$ApiV1NotificationsPostRequestTargetTypeEnumEnumMap, v),
    ),
    targetIds: $checkedConvert(
      'targetIds',
      (v) => (v as List<dynamic>?)?.map((e) => e as String).toList(),
    ),
    title: $checkedConvert('title', (v) => v as String),
    body: $checkedConvert('body', (v) => v as String),
    type: $checkedConvert(
      'type',
      (v) => $enumDecode(_$ApiV1NotificationsPostRequestTypeEnumEnumMap, v),
    ),
    data: $checkedConvert(
      'data',
      (v) =>
          (v as Map<String, dynamic>?)?.map((k, e) => MapEntry(k, e as String)),
    ),
    sendPush: $checkedConvert('sendPush', (v) => v as bool? ?? true),
  );
  return val;
});

Map<String, dynamic> _$ApiV1NotificationsPostRequestToJson(
  ApiV1NotificationsPostRequest instance,
) => <String, dynamic>{
  'targetType':
      _$ApiV1NotificationsPostRequestTargetTypeEnumEnumMap[instance
          .targetType]!,
  'targetIds': ?instance.targetIds,
  'title': instance.title,
  'body': instance.body,
  'type': _$ApiV1NotificationsPostRequestTypeEnumEnumMap[instance.type]!,
  'data': ?instance.data,
  'sendPush': ?instance.sendPush,
};

const _$ApiV1NotificationsPostRequestTargetTypeEnumEnumMap = {
  ApiV1NotificationsPostRequestTargetTypeEnum.all: 'all',
  ApiV1NotificationsPostRequestTargetTypeEnum.individual: 'individual',
  ApiV1NotificationsPostRequestTargetTypeEnum.room: 'room',
  ApiV1NotificationsPostRequestTargetTypeEnum.floor: 'floor',
};

const _$ApiV1NotificationsPostRequestTypeEnumEnumMap = {
  ApiV1NotificationsPostRequestTypeEnum.paymentReminder: 'payment_reminder',
  ApiV1NotificationsPostRequestTypeEnum.paymentVerified: 'payment_verified',
  ApiV1NotificationsPostRequestTypeEnum.complaintUpdate: 'complaint_update',
  ApiV1NotificationsPostRequestTypeEnum.announcement: 'announcement',
  ApiV1NotificationsPostRequestTypeEnum.serviceUpdate: 'service_update',
  ApiV1NotificationsPostRequestTypeEnum.electricityBill: 'electricity_bill',
  ApiV1NotificationsPostRequestTypeEnum.welcome: 'welcome',
  ApiV1NotificationsPostRequestTypeEnum.emergency: 'emergency',
  ApiV1NotificationsPostRequestTypeEnum.mealFeedback: 'meal_feedback',
  ApiV1NotificationsPostRequestTypeEnum.kycUploaded: 'kyc_uploaded',
};
