import 'package:material_ui/material_ui.dart';
import 'package:flutter/services.dart';

import '../../../core/theme/app_theme.dart';
import '../../../core/widgets/toast.dart';
import 'portal_widgets.dart';

void showNoticeDetailDialog(
  BuildContext context,
  Map<String, dynamic> notice,
) {
  final title = notice['title']?.toString() ?? 'Notice';
  final body = notice['content']?.toString() ??
      notice['body']?.toString() ??
      'No content provided.';
  final date =
      notice['createdAt'] != null ? formatDate(notice['createdAt']) : null;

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
                style: TextStyle(
                  fontSize: 12,
                  color: AppTheme.mutedFor(ctx),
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
            Toast.show(
              context,
              'Notice copied to clipboard',
              type: ToastType.success,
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
