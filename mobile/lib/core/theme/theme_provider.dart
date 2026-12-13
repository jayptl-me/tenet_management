import 'package:material_ui/material_ui.dart';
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
    ref.listen<AuthState>(authProvider, (_, next) {
      final raw = next.user?.themePreference;
      if (raw != null && raw.isNotEmpty) _applyAccountPreference(raw);
    });
  }
  final Ref ref;

  PortalThemeId _parse(String raw) => PortalThemeId.values
      .firstWhere((x) => x.name == raw, orElse: () => PortalThemeId.softClay);

  Future<void> _load() async {
    final p = await SharedPreferences.getInstance();
    if (!mounted) return;
    final raw = p.getString('tenet_theme') ?? 'softClay';
    state = state.copyWith(id: _parse(raw));
  }

  Future<void> _applyAccountPreference(String raw) async {
    final id = _parse(raw);
    if (id == state.id) return;
    state = state.copyWith(id: id);
    final p = await SharedPreferences.getInstance();
    await p.setString('tenet_theme', id.name);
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
