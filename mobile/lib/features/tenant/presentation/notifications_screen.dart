import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/models/user.dart';
import '../../shared/widgets/portal_notifications_inbox.dart';
import '../data/tenant_repository.dart';

class TenantNotificationsScreen extends ConsumerWidget {
  const TenantNotificationsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final repo = ref.read(tenantRepositoryProvider);
    return PortalNotificationsInbox(
      role: AppRole.tenant,
      loadNotifications: (userId) => repo.myNotifications(userId: userId),
      markRead: repo.markNotificationRead,
      markAllRead: repo.markAllNotificationsRead,
    );
  }
}
