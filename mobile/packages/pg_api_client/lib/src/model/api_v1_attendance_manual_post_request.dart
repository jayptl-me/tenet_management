//
// AUTO-GENERATED FILE, DO NOT MODIFY!
//

// ignore_for_file: unused_element
import 'package:json_annotation/json_annotation.dart';

part 'api_v1_attendance_manual_post_request.g.dart';


@JsonSerializable(
  checked: true,
  createToJson: true,
  disallowUnrecognizedKeys: false,
  explicitToJson: true,
)
class ApiV1AttendanceManualPostRequest {
  /// Returns a new [ApiV1AttendanceManualPostRequest] instance.
  ApiV1AttendanceManualPostRequest({

    required  this.tenantId,

    required  this.date,

    required  this.status,

     this.checkIn,

     this.checkOut,

     this.method,

     this.notes,
  });

  @JsonKey(
    
    name: r'tenantId',
    required: true,
    includeIfNull: false,
  )


  final String tenantId;



  @JsonKey(
    
    name: r'date',
    required: true,
    includeIfNull: false,
  )


  final String date;



  @JsonKey(
    
    name: r'status',
    required: true,
    includeIfNull: false,
  )


  final ApiV1AttendanceManualPostRequestStatusEnum status;



  @JsonKey(
    
    name: r'checkIn',
    required: false,
    includeIfNull: false,
  )


  final String? checkIn;



  @JsonKey(
    
    name: r'checkOut',
    required: false,
    includeIfNull: false,
  )


  final String? checkOut;



  @JsonKey(
    
    name: r'method',
    required: false,
    includeIfNull: false,
  )


  final ApiV1AttendanceManualPostRequestMethodEnum? method;



  @JsonKey(
    
    name: r'notes',
    required: false,
    includeIfNull: false,
  )


  final String? notes;





    @override
    bool operator ==(Object other) => identical(this, other) || other is ApiV1AttendanceManualPostRequest &&
      other.tenantId == tenantId &&
      other.date == date &&
      other.status == status &&
      other.checkIn == checkIn &&
      other.checkOut == checkOut &&
      other.method == method &&
      other.notes == notes;

    @override
    int get hashCode =>
        tenantId.hashCode +
        date.hashCode +
        status.hashCode +
        checkIn.hashCode +
        checkOut.hashCode +
        method.hashCode +
        notes.hashCode;

  factory ApiV1AttendanceManualPostRequest.fromJson(Map<String, dynamic> json) => _$ApiV1AttendanceManualPostRequestFromJson(json);

  Map<String, dynamic> toJson() => _$ApiV1AttendanceManualPostRequestToJson(this);

  @override
  String toString() {
    return toJson().toString();
  }

}


enum ApiV1AttendanceManualPostRequestStatusEnum {
@JsonValue(r'present')
present(r'present'),
@JsonValue(r'absent')
absent(r'absent'),
@JsonValue(r'on_leave')
onLeave(r'on_leave'),
@JsonValue(r'not_returned')
notReturned(r'not_returned');

const ApiV1AttendanceManualPostRequestStatusEnum(this.value);

final String value;

@override
String toString() => value;
}



enum ApiV1AttendanceManualPostRequestMethodEnum {
@JsonValue(r'manual')
manual(r'manual'),
@JsonValue(r'qr')
qr(r'qr'),
@JsonValue(r'app')
app(r'app');

const ApiV1AttendanceManualPostRequestMethodEnum(this.value);

final String value;

@override
String toString() => value;
}


