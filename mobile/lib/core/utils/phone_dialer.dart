import 'package:url_launcher/url_launcher.dart';

/// Launches the platform phone dialer for [phone].
///
/// Guards against empty or whitespace-only inputs and silently ignores
/// platforms where `tel:` links are unsupported (for example, desktop web).
Future<void> launchPhoneDialer(String phone) async {
  if (phone.trim().isEmpty) return;
  final uri = Uri(scheme: 'tel', path: phone);
  try {
    if (await canLaunchUrl(uri)) {
      await launchUrl(uri);
    }
  } catch (_) {
    // Silent: tel links unsupported on this platform (e.g. desktop web).
  }
}
