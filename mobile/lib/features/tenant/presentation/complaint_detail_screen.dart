import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:image_picker/image_picker.dart';

import '../../shared/widgets/portal_widgets.dart';
import 'home_screen.dart';
import '../../../core/utils/user_error_message.dart';

class TenantComplaintDetailScreen extends ConsumerStatefulWidget {
  const TenantComplaintDetailScreen({super.key, required this.complaintId});

  final String complaintId;

  @override
  ConsumerState<TenantComplaintDetailScreen> createState() =>
      _TenantComplaintDetailScreenState();
}

class _TenantComplaintDetailScreenState
    extends ConsumerState<TenantComplaintDetailScreen> {
  Map<String, dynamic>? _complaint;
  bool _loading = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    Future.microtask(_load);
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final data = await ref
          .read(tenantRepositoryProvider)
          .complaintDetail(widget.complaintId);
      if (!mounted) return;
      setState(() {
        _complaint = data;
        _loading = false;
        if (data == null) {
          _error = 'Complaint not found.';
        }
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = userErrorMessage(e);
        _loading = false;
      });
    }
  }

  Future<void> _showAddPhotoDialog(int currentCount) async {
    if (currentCount >= 5) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Maximum 5 photos already attached.')),
      );
      return;
    }

    try {
      final picked = await ImagePicker().pickImage(
        source: ImageSource.gallery,
        maxWidth: 1800,
        imageQuality: 85,
      );
      if (picked == null || !mounted) return;
      final bytes = await picked.readAsBytes();
      final repository = ref.read(tenantRepositoryProvider);
      final url = await repository.uploadComplaintPhoto(
        filename: picked.name,
        bytes: bytes,
        contentType: picked.mimeType,
      );
      await repository.appendComplaintPhotos(widget.complaintId, [url]);
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Photo attached successfully')),
      );
      await _load();
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(userErrorMessage(e))),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        leading: const TenantBackButton(),
        title: const Text('Complaint'),
      ),
      body: RefreshIndicator(
        onRefresh: _load,
        child: _loading
            ? const SkeletonList(cardCount: 2, height: 140)
            : ListView(
                padding: const EdgeInsets.all(16),
                children: [
                  if (_error != null) ...[
                    ErrorBanner(message: _error!, onRetry: _load),
                    const SizedBox(height: 12),
                  ],
                  if (_complaint != null) _buildContent(context, _complaint!),
                ],
              ),
      ),
    );
  }

  Widget _buildContent(BuildContext context, Map<String, dynamic> c) {
    final room = c['room'];
    final tenant = c['tenant'];
    String? roomNumber;
    if (room is Map) {
      roomNumber = room['roomNumber']?.toString();
    } else if (tenant is Map) {
      final tr = tenant['room'];
      if (tr is Map) roomNumber = tr['roomNumber']?.toString();
    }
    final photos = <String>[];
    final rawPhotos = c['photos'];
    if (rawPhotos is List) {
      for (final p in rawPhotos) {
        final s = p?.toString() ?? '';
        if (s.isNotEmpty) photos.add(s);
      }
    }

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Card(
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Expanded(
                      child: Text(
                        c['title']?.toString() ?? 'Complaint',
                        style: Theme.of(context)
                            .textTheme
                            .titleLarge
                            ?.copyWith(fontWeight: FontWeight.w800),
                      ),
                    ),
                    StatusChip(label: c['status']?.toString() ?? '--'),
                  ],
                ),
                const SizedBox(height: 12),
                _kv(context, 'Category', humanStatusLabel(c['category'])),
                _kv(context, 'Priority', humanStatusLabel(c['priority'])),
                if (roomNumber != null) _kv(context, 'Room', roomNumber),
                _kv(context, 'Created', formatDate(c['createdAt'])),
                if (c['updatedAt'] != null)
                  _kv(context, 'Updated', formatDate(c['updatedAt'])),
              ],
            ),
          ),
        ),
        const SizedBox(height: 16),
        Text(
          'Description',
          style: Theme.of(context)
              .textTheme
              .titleMedium
              ?.copyWith(fontWeight: FontWeight.w800),
        ),
        const SizedBox(height: 8),
        Card(
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Text(
              c['description']?.toString() ?? '--',
              style: const TextStyle(height: 1.4),
            ),
          ),
        ),
        const SizedBox(height: 16),
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            Text(
              'Photos (${photos.length}/5)',
              style: Theme.of(context)
                  .textTheme
                  .titleMedium
                  ?.copyWith(fontWeight: FontWeight.w800),
            ),
            if (c['status'] != 'resolved' &&
                c['status'] != 'dismissed' &&
                photos.length < 5)
              TextButton.icon(
                onPressed: () => _showAddPhotoDialog(photos.length),
                icon: const Icon(Icons.add_photo_alternate_outlined, size: 18),
                label: const Text('Add photo'),
              ),
          ],
        ),
        const SizedBox(height: 8),
        if (photos.isEmpty)
          Card(
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Row(
                children: [
                  Icon(Icons.photo_outlined,
                      color: Theme.of(context).colorScheme.onSurfaceVariant),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      'No photos attached yet.',
                      style: TextStyle(
                          color:
                              Theme.of(context).colorScheme.onSurfaceVariant),
                    ),
                  ),
                  if (c['status'] != 'resolved' && c['status'] != 'dismissed')
                    OutlinedButton.icon(
                      onPressed: () => _showAddPhotoDialog(0),
                      icon: const Icon(Icons.add, size: 16),
                      label: const Text('Attach'),
                    ),
                ],
              ),
            ),
          )
        else
          SizedBox(
            height: 96,
            child: ListView.separated(
              scrollDirection: Axis.horizontal,
              itemCount: photos.length,
              separatorBuilder: (_, __) => const SizedBox(width: 8),
              itemBuilder: (context, i) {
                return ClipRRect(
                  borderRadius: BorderRadius.circular(8),
                  child: Image.network(
                    photos[i],
                    width: 96,
                    height: 96,
                    fit: BoxFit.cover,
                    errorBuilder: (_, __, ___) => Container(
                      width: 96,
                      height: 96,
                      color:
                          Theme.of(context).colorScheme.surfaceContainerHighest,
                      alignment: Alignment.center,
                      child: const Icon(Icons.broken_image_outlined),
                    ),
                  ),
                );
              },
            ),
          ),
        if (c['adminNotes'] != null &&
            c['adminNotes'].toString().trim().isNotEmpty) ...[
          const SizedBox(height: 16),
          Text(
            'Admin notes',
            style: Theme.of(context)
                .textTheme
                .titleMedium
                ?.copyWith(fontWeight: FontWeight.w800),
          ),
          const SizedBox(height: 8),
          Card(
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Text(c['adminNotes'].toString()),
            ),
          ),
        ],
        if (c['resolvedAt'] != null) ...[
          const SizedBox(height: 16),
          _kv(context, 'Resolved', formatDate(c['resolvedAt'])),
        ],
      ],
    );
  }

  Widget _kv(BuildContext context, String label, String value) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 4),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Text(
            label,
            style: TextStyle(
              color: Theme.of(context).colorScheme.onSurfaceVariant,
              fontSize: 14,
            ),
          ),
          Flexible(
            child: Text(
              value,
              textAlign: TextAlign.end,
              style: const TextStyle(fontWeight: FontWeight.w700),
            ),
          ),
        ],
      ),
    );
  }
}
