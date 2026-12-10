import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/models/user.dart';
import '../../shared/widgets/portal_notifications_inbox.dart';
import 'ward_screen.dart';

class GuardianNotificationsScreen extends ConsumerWidget {
  const GuardianNotificationsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final repo = ref.read(guardianRepositoryProvider);
    return PortalNotificationsInbox(
      role: AppRole.guardian,
      loadNotifications: (userId) => repo.myNotifications(userId: userId),
      markRead: repo.markNotificationRead,
      markAllRead: repo.markAllNotificationsRead,
    );
  }
}
