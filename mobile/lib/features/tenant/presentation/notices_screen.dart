import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/network/api_exception.dart';
import '../../../core/theme/app_theme.dart';
import '../../shared/widgets/portal_widgets.dart';
import '../providers/tenant_providers.dart';

class TenantNoticesScreen extends ConsumerWidget {
  const TenantNoticesScreen({super.key});

  void _showNoticeDetail(BuildContext context, Map<String, dynamic> notice) {
    final title = notice['title']?.toString() ?? 'Notice';
    final body = notice['content']?.toString() ??
        notice['body']?.toString() ??
        'No content provided.';
    final date = notice['createdAt'] != null
        ? formatDate(notice['createdAt'])
        : null;

    showDialog<void>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(title, style: const TextStyle(fontWeight: FontWeight.w800)),
        content: SingleChildScrollView(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            mainAxisSize: MainAxisSize.min,
            children: [
              if (date != null) ...[
                Text(
                  'Posted: $date',
                  style: const TextStyle(
                    fontSize: 12,
                    color: AppTheme.muted,
                    fontWeight: FontWeight.w600,
                  ),
                ),
                const SizedBox(height: 12),
              ],
              Text(
                body,
                style: const TextStyle(fontSize: 14, height: 1.4),
              ),
            ],
          ),
        ),
        actions: [
          TextButton.icon(
            icon: const Icon(Icons.copy, size: 16),
            label: const Text('Copy'),
            onPressed: () {
              Clipboard.setData(ClipboardData(text: '$title\n\n$body'));
              Navigator.pop(ctx);
              ScaffoldMessenger.of(context).showSnackBar(
                const SnackBar(content: Text('Notice copied to clipboard')),
              );
            },
          ),
          FilledButton(
            onPressed: () => Navigator.pop(ctx),
            child: const Text('Close'),
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final noticesAsync = ref.watch(tenantNoticesProvider);
    final rows = noticesAsync.valueOrNull ?? const <Map<String, dynamic>>[];
    final loading = noticesAsync.isLoading && !noticesAsync.hasValue;
    final errObj = noticesAsync.hasError ? noticesAsync.error : null;
    final featureDisabled = errObj is ApiException && errObj.isFeatureDisabled;
    final error = errObj is ApiException
        ? errObj.message
        : errObj?.toString().replaceFirst('Exception: ', '');

    return Scaffold(
      appBar: AppBar(title: const Text('Notices')),
      body: RefreshIndicator(
        onRefresh: () => ref.read(tenantNoticesProvider.notifier).refresh(),
        child: loading
            ? const SkeletonList(cardCount: 4, height: 80)
            : featureDisabled
                ? ListView(
                    physics: const AlwaysScrollableScrollPhysics(),
                    children: const [
                      SizedBox(height: 80),
                      FeatureDisabledWidget(
                        message:
                            'Notice board is not enabled. Contact your PG manager.',
                      ),
                    ],
                  )
                : ListView(
                    padding: const EdgeInsets.all(16),
                    children: [
                      if (error != null) ErrorBanner(message: error),
                      if (rows.isEmpty)
                        const EmptyState(message: 'No notices')
                      else
                        ...rows.map(
                          (n) => ListCard(
                            title: n['title']?.toString() ?? 'Notice',
                            subtitle: n['content']?.toString() ??
                                n['body']?.toString(),
                            trailing: Row(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                if (n['pinned'] == true)
                                  const Padding(
                                    padding: EdgeInsets.only(right: 4),
                                    child: StatusChip(label: 'Pinned'),
                                  ),
                                const Icon(Icons.chevron_right, size: 20),
                              ],
                            ),
                            onTap: () => _showNoticeDetail(context, n),
                          ),
                        ),
                    ],
                  ),
      ),
    );
  }
}
