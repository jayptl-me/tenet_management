import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/theme/app_theme.dart';
import '../../../core/theme/theme_provider.dart';

class SettingsScreen extends ConsumerWidget {
  const SettingsScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final selected = ref.watch(themePreferenceProvider).id;
    return Scaffold(
        appBar: AppBar(title: const Text('Settings')),
        body: ListView(padding: const EdgeInsets.all(16), children: [
          Text('Theme', style: Theme.of(context).textTheme.titleLarge),
          const SizedBox(height: 8),
          const Text('One tap applies and saves the theme.'),
          const SizedBox(height: 16),
          for (final id in PortalThemeId.values)
            _ThemePreviewCard(
                id: id,
                selected: id == selected,
                onTap: () =>
                    ref.read(themePreferenceProvider.notifier).select(id))
        ]));
  }
}

class _ThemePreviewCard extends StatelessWidget {
  const _ThemePreviewCard(
      {required this.id, required this.selected, required this.onTap});
  final PortalThemeId id;
  final bool selected;
  final VoidCallback onTap;
  @override
  Widget build(BuildContext context) {
    final light = AppTheme.forMode(id, Brightness.light);
    final dark = AppTheme.forMode(id, Brightness.dark);
    final lt = light.extension<PortalThemeTokens>()!;
    return Card(
        child: InkWell(
            onTap: onTap,
            borderRadius: BorderRadius.circular(lt.radius),
            child: Padding(
                padding: const EdgeInsets.all(12),
                child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(children: [
                        Expanded(
                            child: Text(lt.label,
                                style: const TextStyle(
                                    fontWeight: FontWeight.w800))),
                        if (selected)
                          Icon(Icons.check_circle,
                              color: Theme.of(context).colorScheme.primary)
                      ]),
                      const SizedBox(height: 10),
                      Row(children: [
                        Expanded(child: _Mini(theme: light)),
                        const SizedBox(width: 8),
                        Expanded(child: _Mini(theme: dark))
                      ])
                    ]))));
  }
}

class _Mini extends StatelessWidget {
  const _Mini({required this.theme});
  final ThemeData theme;
  @override
  Widget build(BuildContext context) {
    final t = theme.extension<PortalThemeTokens>()!;
    return Container(
        height: 82,
        decoration: BoxDecoration(
            color: t.bg,
            borderRadius: BorderRadius.circular(8),
            border: Border.all(color: t.border, width: t.borderWidth)),
        padding: const EdgeInsets.all(8),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Container(
              height: 16,
              width: 72,
              decoration: BoxDecoration(
                  color: t.card,
                  borderRadius: BorderRadius.circular(4),
                  border: Border.all(color: t.border, width: t.borderWidth))),
          const Spacer(),
          Row(children: [
            Container(
                width: 34,
                height: 12,
                decoration: BoxDecoration(
                    color: t.accent, borderRadius: BorderRadius.circular(999))),
            const SizedBox(width: 6),
            Expanded(child: Container(height: 6, color: t.muted))
          ])
        ]));
  }
}
