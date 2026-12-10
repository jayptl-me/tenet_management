//
// AUTO-GENERATED FILE, DO NOT MODIFY!
//

// ignore_for_file: unused_element
import 'package:json_annotation/json_annotation.dart';

part 'api_v1_visitors_post_request.g.dart';


@JsonSerializable(
  checked: true,
  createToJson: true,
  disallowUnrecognizedKeys: false,
  explicitToJson: true,
)
class ApiV1VisitorsPostRequest {
  /// Returns a new [ApiV1VisitorsPostRequest] instance.
  ApiV1VisitorsPostRequest({

     this.tenantId,

    required  this.visitorName,

    required  this.visitorPhone,

    required  this.purpose,

    required  this.expectedArrival,
  });

  @JsonKey(
    
    name: r'tenantId',
    required: false,
    includeIfNull: false,
  )


  final String? tenantId;



  @JsonKey(
    
    name: r'visitorName',
    required: true,
    includeIfNull: false,
  )


  final String visitorName;



  @JsonKey(
    
    name: r'visitorPhone',
    required: true,
    includeIfNull: false,
  )


  final String visitorPhone;



  @JsonKey(
    
    name: r'purpose',
    required: true,
    includeIfNull: false,
  )


  final String purpose;



  @JsonKey(
    
    name: r'expectedArrival',
    required: true,
    includeIfNull: false,
  )


  final String expectedArrival;





    @override
    bool operator ==(Object other) => identical(this, other) || other is ApiV1VisitorsPostRequest &&
      other.tenantId == tenantId &&
      other.visitorName == visitorName &&
      other.visitorPhone == visitorPhone &&
      other.purpose == purpose &&
      other.expectedArrival == expectedArrival;

    @override
    int get hashCode =>
        tenantId.hashCode +
        visitorName.hashCode +
        visitorPhone.hashCode +
        purpose.hashCode +
        expectedArrival.hashCode;

  factory ApiV1VisitorsPostRequest.fromJson(Map<String, dynamic> json) => _$ApiV1VisitorsPostRequestFromJson(json);

  Map<String, dynamic> toJson() => _$ApiV1VisitorsPostRequestToJson(this);

  @override
  String toString() {
    return toJson().toString();
  }

}

