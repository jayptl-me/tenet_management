import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../features/auth/providers/auth_provider.dart';
import '../network/api_client.dart';
import 'regional_profile.dart';

/// Feature flags from public `GET /app-config` (features object).
/// Used to hide gated portal nav before the user hits a 403.
class AppFeatures {
  const AppFeatures({
    this.attendanceEnabled = true,
    this.laundryEnabled = true,
    this.messEnabled = true,
    this.messFeedbackEnabled = true,
    this.visitorManagementEnabled = true,
    this.guardianPortalEnabled = true,
    this.noticeBoardEnabled = true,
    this.emergencyAlertsEnabled = true,
    this.pgName,
    this.regional = RegionalProfile.defaultProfile,
  });

  final bool attendanceEnabled;
  final bool laundryEnabled;
  final bool messEnabled;
  final bool messFeedbackEnabled;
  final bool visitorManagementEnabled;
  final bool guardianPortalEnabled;
  final bool noticeBoardEnabled;
  final bool emergencyAlertsEnabled;
  final String? pgName;
  final RegionalProfile regional;

  /// Leaves are gated by the same API flag as attendance.
  bool get leavesEnabled => attendanceEnabled;

  static AppFeatures fromJson(Map<String, dynamic> data) {
    final features = data['features'];
    Map<String, dynamic> f = {};
    if (features is Map) {
      f = Map<String, dynamic>.from(features);
    }
    bool flag(String key, {bool defaultValue = true}) {
      final v = f[key];
      if (v is bool) return v;
      return defaultValue;
    }

    final rawRegional = data['regional'];
    final regional = rawRegional is Map
        ? RegionalProfile.fromJson(Map<String, dynamic>.from(rawRegional))
        : RegionalProfile.defaultProfile;
    RegionalProfile.active = regional;

    return AppFeatures(
      attendanceEnabled: flag('attendanceEnabled'),
      laundryEnabled: flag('laundryEnabled'),
      messEnabled: f['messEnabled'] is bool
          ? f['messEnabled'] as bool
          : flag('messFeedbackEnabled'),
      messFeedbackEnabled: flag('messFeedbackEnabled'),
      visitorManagementEnabled: flag('visitorManagementEnabled'),
      guardianPortalEnabled: flag('guardianPortalEnabled'),
      noticeBoardEnabled: flag('noticeBoardEnabled'),
      emergencyAlertsEnabled: flag('emergencyAlertsEnabled'),
      pgName: data['pgName']?.toString(),
      regional: regional,
    );
  }
}

class AppFeaturesNotifier extends StateNotifier<AsyncValue<AppFeatures>> {
  AppFeaturesNotifier(this._api) : super(const AsyncValue.loading()) {
    load();
  }

  final ApiClient _api;

  Future<void> load() async {
    state = const AsyncValue.loading();
    try {
      final data = await _api.getJson('app-config', parse: (d) => d);
      if (data is Map) {
        state = AsyncValue.data(
          AppFeatures.fromJson(Map<String, dynamic>.from(data)),
        );
      } else {
        state = const AsyncValue.data(AppFeatures());
      }
    } catch (e, st) {
      // On failure keep permissive defaults so core nav still works;
      // individual screens still handle FEATURE_DISABLED 403.
      state = AsyncValue.data(const AppFeatures());
      // Preserve stack for debug without failing the portal shell.
      assert(() {
        // ignore: avoid_print
        print('app-config load failed: $e\n$st');
        return true;
      }());
    }
  }
}

final appFeaturesProvider =
    StateNotifierProvider<AppFeaturesNotifier, AsyncValue<AppFeatures>>((ref) {
  return AppFeaturesNotifier(ref.watch(apiClientProvider));
});

/// Derived regional profile provider backed by [appFeaturesProvider].
/// Widgets should watch this provider so they rebuild when `GET /app-config`
/// hydrates, while [RegionalProfile.active] stays synced for non-widget helpers.
final regionalProfileProvider = Provider<RegionalProfile>((ref) {
  final features = ref.watch(appFeaturesProvider).valueOrNull;
  if (features != null) {
    RegionalProfile.active = features.regional;
    return features.regional;
  }
  return RegionalProfile.active;
});
