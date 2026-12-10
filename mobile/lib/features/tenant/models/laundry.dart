import 'package:equatable/equatable.dart';

class LaundrySlot extends Equatable {
  const LaundrySlot({
    required this.id,
    this.slotDate,
    this.slotTime,
    this.items,
    this.notes,
    this.status = '',
  });

  final String id;
  final String? slotDate;
  final String? slotTime;
  final int? items;
  final String? notes;
  final String status;

  factory LaundrySlot.fromJson(Map<String, dynamic> json) {
    final rawItems = json['items'];
    return LaundrySlot(
      id: (json['_id'] ?? json['id'])?.toString() ?? '',
      slotDate: json['slotDate']?.toString(),
      slotTime: json['slotTime']?.toString(),
      items: rawItems is num ? rawItems.toInt() : int.tryParse('$rawItems'),
      notes: json['notes']?.toString(),
      status: json['status']?.toString() ?? '',
    );
  }

  @override
  List<Object?> get props => [id, slotDate, slotTime, items, notes, status];
}

class WashingMachineUser extends Equatable {
  const WashingMachineUser({
    this.id,
    this.name,
    this.room,
  });

  final String? id;
  final String? name;
  final String? room;

  factory WashingMachineUser.fromJson(Map<String, dynamic> json) {
    return WashingMachineUser(
      id: (json['id'] ?? json['_id'])?.toString(),
      name: json['name']?.toString(),
      room: json['room']?.toString(),
    );
  }

  @override
  List<Object?> get props => [id, name, room];
}

class WashingMachine extends Equatable {
  const WashingMachine({
    required this.id,
    this.label,
    this.machineNumber,
    this.status = 'available',
    this.currentUser,
    this.timerEndsAt,
  });

  final String id;
  final String? label;
  final Object? machineNumber;
  final String status;
  final WashingMachineUser? currentUser;
  final String? timerEndsAt;

  String get displayLabel =>
      (label != null && label!.isNotEmpty)
          ? label!
          : 'Machine ${machineNumber ?? ''}';

  factory WashingMachine.fromJson(Map<String, dynamic> json) {
    final rawUser = json['currentUser'];
    return WashingMachine(
      id: (json['_id'] ?? json['id'])?.toString() ?? '',
      label: json['label']?.toString(),
      machineNumber: json['machineNumber'],
      status: json['status']?.toString() ?? 'available',
      currentUser: rawUser is Map
          ? WashingMachineUser.fromJson(Map<String, dynamic>.from(rawUser))
          : null,
      timerEndsAt: json['timerEndsAt']?.toString(),
    );
  }

  @override
  List<Object?> get props => [
        id,
        label,
        machineNumber,
        status,
        currentUser,
        timerEndsAt,
      ];
}

class FloorInfo extends Equatable {
  const FloorInfo({
    this.id,
    this.label,
    this.floorNumber,
  });

  final String? id;
  final String? label;
  final Object? floorNumber;

  String get displayName =>
      (label != null && label!.isNotEmpty)
          ? label!
          : 'Floor ${floorNumber ?? ''}';

  factory FloorInfo.fromJson(Map<String, dynamic> json) {
    return FloorInfo(
      id: (json['_id'] ?? json['id'])?.toString(),
      label: json['label']?.toString(),
      floorNumber: json['floorNumber'],
    );
  }

  @override
  List<Object?> get props => [id, label, floorNumber];
}

class FloorWashingMachines extends Equatable {
  const FloorWashingMachines({
    this.floor,
    this.machines = const [],
  });

  final FloorInfo? floor;
  final List<WashingMachine> machines;

  factory FloorWashingMachines.fromJson(Map<String, dynamic> json) {
    final rawFloor = json['floor'];
    final rawMachines = json['machines'];
    return FloorWashingMachines(
      floor: rawFloor is Map
          ? FloorInfo.fromJson(Map<String, dynamic>.from(rawFloor))
          : null,
      machines: rawMachines is List
          ? rawMachines
              .whereType<Map<dynamic, dynamic>>()
              .map(
                (e) => WashingMachine.fromJson(Map<String, dynamic>.from(e)),
              )
              .toList()
          : const [],
    );
  }

  @override
  List<Object?> get props => [floor, machines];
}
