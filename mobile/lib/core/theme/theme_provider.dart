import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../features/auth/providers/auth_provider.dart';
import 'app_theme.dart';

class ThemePreferenceState {
  const ThemePreferenceState(
      {this.id = PortalThemeId.softClay, this.mode = ThemeMode.system});
  final PortalThemeId id;
  final ThemeMode mode;
  ThemePreferenceState copyWith({PortalThemeId? id, ThemeMode? mode}) =>
      ThemePreferenceState(id: id ?? this.id, mode: mode ?? this.mode);
}

class ThemePreferenceNotifier extends StateNotifier<ThemePreferenceState> {
  ThemePreferenceNotifier(this.ref) : super(const ThemePreferenceState()) {
    _load();
  }
  final Ref ref;
  Future<void> _load() async {
    final p = await SharedPreferences.getInstance();
    final raw = p.getString('tenet_theme') ?? 'softClay';
    final id = PortalThemeId.values
        .firstWhere((x) => x.name == raw, orElse: () => PortalThemeId.softClay);
    state = state.copyWith(id: id);
  }

  Future<void> select(PortalThemeId id) async {
    state = state.copyWith(id: id);
    final p = await SharedPreferences.getInstance();
    await p.setString('tenet_theme', id.name);
    try {
      await ref.read(apiClientProvider).patchJson('auth/theme',
          body: {'themePreference': id.name}, parse: (_) => null);
    } catch (_) {}
  }
}

final themePreferenceProvider =
    StateNotifierProvider<ThemePreferenceNotifier, ThemePreferenceState>(
        (ref) => ThemePreferenceNotifier(ref));
