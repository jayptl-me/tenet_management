import 'package:equatable/equatable.dart';

class DailyMenu extends Equatable {
  const DailyMenu({
    required this.date,
    this.dayOfWeek,
    this.breakfast = const [],
    this.lunch = const [],
    this.snacks = const [],
    this.dinner = const [],
    this.specialItem,
    this.isMessHoliday = false,
  });

  final String date;
  final String? dayOfWeek;
  final List<String> breakfast;
  final List<String> lunch;
  final List<String> snacks;
  final List<String> dinner;
  final String? specialItem;
  final bool isMessHoliday;

  List<String> itemsForSlot(String slot) {
    switch (slot.toLowerCase()) {
      case 'breakfast':
        return breakfast;
      case 'lunch':
        return lunch;
      case 'snacks':
        return snacks;
      case 'dinner':
        return dinner;
      default:
        return const [];
    }
  }

  factory DailyMenu.fromJson(Map<String, dynamic> json) {
    final mealsMap = json['meals'] is Map<dynamic, dynamic>
        ? json['meals'] as Map<dynamic, dynamic>
        : json;

    return DailyMenu(
      date: json['date']?.toString() ?? '',
      dayOfWeek: json['dayOfWeek']?.toString(),
      breakfast: _extractSlotItems(mealsMap['breakfast']),
      lunch: _extractSlotItems(mealsMap['lunch']),
      snacks: _extractSlotItems(mealsMap['snacks']),
      dinner: _extractSlotItems(mealsMap['dinner']),
      specialItem: json['specialItem']?.toString(),
      isMessHoliday: json['isMessHoliday'] == true,
    );
  }

  static List<String> _extractSlotItems(dynamic slotData) {
    if (slotData is List) {
      return slotData
          .map((e) => e is Map<dynamic, dynamic>
              ? (e['name']?.toString() ?? '')
              : e.toString())
          .where((e) => e.trim().isNotEmpty)
          .toList();
    }
    if (slotData is Map<dynamic, dynamic> && slotData['items'] is List) {
      return _extractSlotItems(slotData['items']);
    }
    return const [];
  }

  @override
  List<Object?> get props => [
        date,
        dayOfWeek,
        breakfast,
        lunch,
        snacks,
        dinner,
        specialItem,
        isMessHoliday,
      ];
}

class MealFeedback extends Equatable {
  const MealFeedback({
    required this.id,
    required this.date,
    required this.mealType,
    required this.rating,
    this.comment,
    this.categories = const [],
  });

  final String id;
  final String date;
  final String mealType;
  final int rating;
  final String? comment;
  final List<String> categories;

  factory MealFeedback.fromJson(Map<String, dynamic> json) {
    final rawId = json['_id'] ?? json['id'];
    final rawRating = json['rating'];
    final rating = rawRating is num
        ? rawRating.toInt()
        : int.tryParse(rawRating?.toString() ?? '') ?? 0;
    final rawCategories = json['categories'];
    final categories = rawCategories is List
        ? rawCategories
            .map((e) => e?.toString() ?? '')
            .where((e) => e.isNotEmpty)
            .toList()
        : const <String>[];

    return MealFeedback(
      id: rawId?.toString() ?? '',
      date: json['date']?.toString() ?? '--',
      mealType: json['mealType']?.toString() ?? '--',
      rating: rating,
      comment: json['comment']?.toString(),
      categories: categories,
    );
  }

  @override
  List<Object?> get props => [id, date, mealType, rating, comment, categories];
}
