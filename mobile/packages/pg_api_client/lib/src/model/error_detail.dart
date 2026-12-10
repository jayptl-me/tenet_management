//
// AUTO-GENERATED FILE, DO NOT MODIFY!
//

// ignore_for_file: unused_element
import 'package:json_annotation/json_annotation.dart';

part 'error_detail.g.dart';


@JsonSerializable(
  checked: true,
  createToJson: true,
  disallowUnrecognizedKeys: false,
  explicitToJson: true,
)
class ErrorDetail {
  /// Returns a new [ErrorDetail] instance.
  ErrorDetail({

    required  this.code,

    required  this.message,

     this.requestId,

     this.details,

     this.debugMessage,

     this.debugStack,
  });

  @JsonKey(
    
    name: r'code',
    required: true,
    includeIfNull: false,
  )


  final String code;



  @JsonKey(
    
    name: r'message',
    required: true,
    includeIfNull: false,
  )


  final String message;



  @JsonKey(
    
    name: r'requestId',
    required: false,
    includeIfNull: false,
  )


  final String? requestId;



  @JsonKey(
    
    name: r'details',
    required: false,
    includeIfNull: false,
  )


  final Map<String, Object>? details;



  @JsonKey(
    
    name: r'debugMessage',
    required: false,
    includeIfNull: false,
  )


  final String? debugMessage;



  @JsonKey(
    
    name: r'debugStack',
    required: false,
    includeIfNull: false,
  )


  final String? debugStack;





    @override
    bool operator ==(Object other) => identical(this, other) || other is ErrorDetail &&
      other.code == code &&
      other.message == message &&
      other.requestId == requestId &&
      other.details == details &&
      other.debugMessage == debugMessage &&
      other.debugStack == debugStack;

    @override
    int get hashCode =>
        code.hashCode +
        message.hashCode +
        requestId.hashCode +
        details.hashCode +
        debugMessage.hashCode +
        debugStack.hashCode;

  factory ErrorDetail.fromJson(Map<String, dynamic> json) => _$ErrorDetailFromJson(json);

  Map<String, dynamic> toJson() => _$ErrorDetailToJson(this);

  @override
  String toString() {
    return toJson().toString();
  }

}

