// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'api_v1_leaves_id_reject_put_request.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

ApiV1LeavesIdRejectPutRequest _$ApiV1LeavesIdRejectPutRequestFromJson(
  Map<String, dynamic> json,
) => $checkedCreate('ApiV1LeavesIdRejectPutRequest', json, ($checkedConvert) {
  final val = ApiV1LeavesIdRejectPutRequest(
    adminNotes: $checkedConvert('adminNotes', (v) => v as String?),
  );
  return val;
});

Map<String, dynamic> _$ApiV1LeavesIdRejectPutRequestToJson(
  ApiV1LeavesIdRejectPutRequest instance,
) => <String, dynamic>{'adminNotes': ?instance.adminNotes};
