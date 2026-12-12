import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/network/api_exception.dart';
import '../../shared/widgets/notice_detail_dialog.dart';
import '../../shared/widgets/portal_widgets.dart';
import 'guardian_sign_out.dart';
import 'ward_screen.dart';
import '../../../core/utils/user_error_message.dart';

class GuardianNoticesScreen extends ConsumerStatefulWidget {
  const GuardianNoticesScreen({super.key});

  @override
  ConsumerState<GuardianNoticesScreen> createState() =>
      _GuardianNoticesScreenState();
}

class _GuardianNoticesScreenState extends ConsumerState<GuardianNoticesScreen> {
  bool _loading = true;
  String? _error;
  bool _featureDisabled = false;
  List<Map<String, dynamic>> _rows = [];

  @override
  void initState() {
    super.initState();
    Future.microtask(_load);
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
      _featureDisabled = false;
    });
    try {
      final rows = await ref.read(guardianRepositoryProvider).notices();
      if (!mounted) return;
      setState(() {
        _rows = rows;
        _loading = false;
      });
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() {
        _featureDisabled = e.isFeatureDisabled;
        _error = e.message;
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = userErrorMessage(e);
        _loading = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Notices'),
        actions: [
          IconButton(
            onPressed: _load,
            icon: const Icon(Icons.refresh),
            tooltip: 'Refresh',
          ),
          IconButton(
            tooltip: 'Sign out',
            icon: const Icon(Icons.logout),
            onPressed: () => confirmGuardianSignOut(context, ref),
          ),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: _load,
        child: _loading
            ? const SkeletonList(cardCount: 4, height: 80)
            : _featureDisabled
                ? ListView(
                    physics: const AlwaysScrollableScrollPhysics(),
                    children: const [
                      SizedBox(height: 80),
                      FeatureDisabledWidget(
                        message:
                            'Notices or guardian portal is not enabled. Contact the PG manager.',
                      ),
                    ],
                  )
                : ListView(
                    padding: const EdgeInsets.all(16),
                    children: [
                      if (_error != null) ...[
                        ErrorBanner(message: _error!, onRetry: _load),
                        const SizedBox(height: 12),
                      ],
                      if (_rows.isEmpty && _error == null)
                        const EmptyState(
                          message: 'No notices for your ward',
                          hint: 'Nothing has been posted for your ward yet. '
                              'No action needed.',
                        )
                      else
                        ..._rows.map(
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
                            onTap: () => showNoticeDetailDialog(context, n),
                          ),
                        ),
                    ],
                  ),
      ),
    );
  }
}
