//
// AUTO-GENERATED FILE, DO NOT MODIFY!
//

// ignore_for_file: unused_element
import 'package:json_annotation/json_annotation.dart';

part 'api_v1_visitors_id_put_request.g.dart';


@JsonSerializable(
  checked: true,
  createToJson: true,
  disallowUnrecognizedKeys: false,
  explicitToJson: true,
)
class ApiV1VisitorsIdPutRequest {
  /// Returns a new [ApiV1VisitorsIdPutRequest] instance.
  ApiV1VisitorsIdPutRequest({

     this.visitorName,

     this.visitorPhone,

     this.purpose,

     this.expectedArrival,
  });

  @JsonKey(
    
    name: r'visitorName',
    required: false,
    includeIfNull: false,
  )


  final String? visitorName;



  @JsonKey(
    
    name: r'visitorPhone',
    required: false,
    includeIfNull: false,
  )


  final String? visitorPhone;



  @JsonKey(
    
    name: r'purpose',
    required: false,
    includeIfNull: false,
  )


  final String? purpose;



  @JsonKey(
    
    name: r'expectedArrival',
    required: false,
    includeIfNull: false,
  )


  final String? expectedArrival;





    @override
    bool operator ==(Object other) => identical(this, other) || other is ApiV1VisitorsIdPutRequest &&
      other.visitorName == visitorName &&
      other.visitorPhone == visitorPhone &&
      other.purpose == purpose &&
      other.expectedArrival == expectedArrival;

    @override
    int get hashCode =>
        visitorName.hashCode +
        visitorPhone.hashCode +
        purpose.hashCode +
        expectedArrival.hashCode;

  factory ApiV1VisitorsIdPutRequest.fromJson(Map<String, dynamic> json) => _$ApiV1VisitorsIdPutRequestFromJson(json);

  Map<String, dynamic> toJson() => _$ApiV1VisitorsIdPutRequestToJson(this);

  @override
  String toString() {
    return toJson().toString();
  }

}

