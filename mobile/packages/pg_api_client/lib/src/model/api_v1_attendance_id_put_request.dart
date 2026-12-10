//
// AUTO-GENERATED FILE, DO NOT MODIFY!
//

// ignore_for_file: unused_element
import 'package:json_annotation/json_annotation.dart';

part 'api_v1_attendance_id_put_request.g.dart';


@JsonSerializable(
  checked: true,
  createToJson: true,
  disallowUnrecognizedKeys: false,
  explicitToJson: true,
)
class ApiV1AttendanceIdPutRequest {
  /// Returns a new [ApiV1AttendanceIdPutRequest] instance.
  ApiV1AttendanceIdPutRequest({

     this.date,

     this.status,

     this.checkInTime,

     this.checkOutTime,

     this.checkIn,

     this.checkOut,

     this.notes,
  });

  @JsonKey(
    
    name: r'date',
    required: false,
    includeIfNull: false,
  )


  final String? date;



  @JsonKey(
    
    name: r'status',
    required: false,
    includeIfNull: false,
  )


  final ApiV1AttendanceIdPutRequestStatusEnum? status;



  @JsonKey(
    
    name: r'checkInTime',
    required: false,
    includeIfNull: false,
  )


  final String? checkInTime;



  @JsonKey(
    
    name: r'checkOutTime',
    required: false,
    includeIfNull: false,
  )


  final String? checkOutTime;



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
    
    name: r'notes',
    required: false,
    includeIfNull: false,
  )


  final String? notes;





    @override
    bool operator ==(Object other) => identical(this, other) || other is ApiV1AttendanceIdPutRequest &&
      other.date == date &&
      other.status == status &&
      other.checkInTime == checkInTime &&
      other.checkOutTime == checkOutTime &&
      other.checkIn == checkIn &&
      other.checkOut == checkOut &&
      other.notes == notes;

    @override
    int get hashCode =>
        date.hashCode +
        status.hashCode +
        checkInTime.hashCode +
        checkOutTime.hashCode +
        checkIn.hashCode +
        checkOut.hashCode +
        notes.hashCode;

  factory ApiV1AttendanceIdPutRequest.fromJson(Map<String, dynamic> json) => _$ApiV1AttendanceIdPutRequestFromJson(json);

  Map<String, dynamic> toJson() => _$ApiV1AttendanceIdPutRequestToJson(this);

  @override
  String toString() {
    return toJson().toString();
  }

}


enum ApiV1AttendanceIdPutRequestStatusEnum {
@JsonValue(r'present')
present(r'present'),
@JsonValue(r'absent')
absent(r'absent'),
@JsonValue(r'on_leave')
onLeave(r'on_leave'),
@JsonValue(r'not_returned')
notReturned(r'not_returned');

const ApiV1AttendanceIdPutRequestStatusEnum(this.value);

final String value;

@override
String toString() => value;
}


