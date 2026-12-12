import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/network/api_exception.dart';
import '../../../core/utils/user_error_message.dart';
import '../../shared/widgets/portal_widgets.dart';
import 'ward_screen.dart';

class GuardianLeavesScreen extends ConsumerStatefulWidget {
  const GuardianLeavesScreen({super.key});

  @override
  ConsumerState<GuardianLeavesScreen> createState() =>
      _GuardianLeavesScreenState();
}

class _GuardianLeavesScreenState extends ConsumerState<GuardianLeavesScreen> {
  bool _loading = true;
  String? _error;
  bool _featureDisabled = false;
  List<Map<String, dynamic>> _rows = [];
  String? _sharingLevel;
  String? _metaMessage;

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
      final result = await ref.read(guardianRepositoryProvider).wardLeaves();
      if (!mounted) return;
      setState(() {
        _rows = result.rows;
        _sharingLevel = result.sharingLevel;
        _metaMessage = result.message;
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
    final isConsentHidden = _sharingLevel == 'hidden';
    final hiddenMessage =
        (_metaMessage != null && _metaMessage!.trim().isNotEmpty)
            ? _metaMessage!.trim()
            : 'The resident has chosen not to share leave details.';

    return Scaffold(
      appBar: AppBar(
        title: const Text('Ward leaves'),
        actions: [
          IconButton(onPressed: _load, icon: const Icon(Icons.refresh)),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: _load,
        child: _loading
            ? const SkeletonList(cardCount: 4, height: 76)
            : _featureDisabled
                ? ListView(
                    physics: const AlwaysScrollableScrollPhysics(),
                    children: const [
                      SizedBox(height: 80),
                      FeatureDisabledWidget(),
                    ],
                  )
                : ListView(
                    padding: const EdgeInsets.all(16),
                    children: [
                      if (_error != null) ...[
                        ErrorBanner(message: _error!, onRetry: _load),
                        const SizedBox(height: 12),
                      ],
                      Card(
                        child: Padding(
                          padding: const EdgeInsets.all(14),
                          child: Text(
                            'Leave visibility is age-aware. Minor ward leave details are visible to the linked guardian. Adult residents control what their guardian can see, and private admin notes are never shown here.',
                            style: Theme.of(context).textTheme.bodySmall,
                          ),
                        ),
                      ),
                      const SizedBox(height: 12),
                      if (_rows.isEmpty && _error == null)
                        isConsentHidden
                            ? EmptyState(
                                icon: Icons.lock_outline,
                                message: hiddenMessage,
                              )
                            : const EmptyState(
                                icon: Icons.event_note_outlined,
                                message:
                                    'No leave applications found for your ward.',
                              )
                      else
                        ..._rows.map(
                          (leave) => ListCard(
                            title:
                                '${formatDate(leave['fromDate'])} – ${formatDate(leave['toDate'])}',
                            subtitle: leave['reason']?.toString().isNotEmpty == true
                                ? leave['reason'].toString()
                                : 'Dates and status shared by resident',
                            trailing: StatusChip(
                              label: humanStatusLabel(
                                leave['status']?.toString() ?? 'pending',
                              ),
                            ),
                          ),
                        ),
                    ],
                  ),
      ),
    );
  }
}
