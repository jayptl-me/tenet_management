import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/theme/app_theme.dart';
import '../../../core/theme/theme_provider.dart';
import '../../shared/widgets/portal_widgets.dart';

class SettingsScreen extends ConsumerWidget {
  const SettingsScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final selected = ref.watch(themePreferenceProvider).id;
    return Scaffold(
        appBar: AppBar(
          leading: const TenantBackButton(),
          title: const Text('Settings'),
        ),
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
    final cardRadius = BorderRadius.circular(t.radius);
    return Container(
      height: 126,
      decoration: BoxDecoration(
        color: t.bg,
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: t.border, width: t.borderWidth),
      ),
      clipBehavior: Clip.antiAlias,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            height: 24,
            width: double.infinity,
            color: t.card,
            padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
            child: Text(
              'Aa',
              style: theme.textTheme.titleSmall?.copyWith(fontSize: 12),
            ),
          ),
          Expanded(
            child: Padding(
              padding: const EdgeInsets.all(7),
              child: Container(
                width: double.infinity,
                decoration: BoxDecoration(
                  color: t.card,
                  borderRadius: cardRadius,
                  border: Border.all(color: t.border, width: t.borderWidth),
                  boxShadow: t.neumorph
                      ? [
                          BoxShadow(
                            color: t.muted.withValues(alpha: .28),
                            blurRadius: 8,
                            offset: const Offset(2, 3),
                          ),
                        ]
                      : null,
                ),
                padding: const EdgeInsets.all(7),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'Rent',
                      style: theme.textTheme.headlineSmall
                          ?.copyWith(fontSize: 17, height: 1),
                    ),
                    const SizedBox(height: 5),
                    Container(height: 4, width: 72, color: t.muted),
                    const SizedBox(height: 4),
                    Container(height: 4, width: 48, color: t.muted),
                    const Spacer(),
                    Row(children: [
                      Container(
                        padding: const EdgeInsets.symmetric(
                            horizontal: 10, vertical: 5),
                        decoration: BoxDecoration(
                          color: t.accent,
                          borderRadius: BorderRadius.circular(999),
                        ),
                        child: Text(
                          'Pay',
                          style: theme.textTheme.labelLarge?.copyWith(
                              color: t.onAccent, fontSize: 9, height: 1),
                        ),
                      ),
                      const SizedBox(width: 7),
                      Expanded(
                        child: Container(
                          height: 5,
                          decoration: BoxDecoration(
                            color: t.muted.withValues(alpha: .45),
                            borderRadius: BorderRadius.circular(99),
                          ),
                        ),
                      ),
                    ]),
                  ],
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}
