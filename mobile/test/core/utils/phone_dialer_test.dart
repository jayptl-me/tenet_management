import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
// ignore: depend_on_referenced_packages
import 'package:plugin_platform_interface/plugin_platform_interface.dart';
import 'package:tenet_pg_portal/core/utils/phone_dialer.dart';
// ignore: depend_on_referenced_packages
import 'package:url_launcher_platform_interface/link.dart';
// ignore: depend_on_referenced_packages
import 'package:url_launcher_platform_interface/url_launcher_platform_interface.dart';

class _FakeUrlLauncherPlatform extends UrlLauncherPlatform
    with MockPlatformInterfaceMixin {
  @override
  LinkDelegate? get linkDelegate => null;

  bool canLaunchResult = true;
  bool throwOnCanLaunch = false;
  bool throwOnLaunch = false;
  final List<String> checkedUrls = [];
  final List<String> launchedUrls = [];

  @override
  Future<bool> canLaunch(String url) async {
    checkedUrls.add(url);
    if (throwOnCanLaunch) {
      throw PlatformException(code: 'UNSUPPORTED', message: 'tel unsupported');
    }
    return canLaunchResult;
  }

  @override
  Future<bool> launchUrl(String url, LaunchOptions options) async {
    launchedUrls.add(url);
    if (throwOnLaunch) {
      throw PlatformException(code: 'LAUNCH_ERROR', message: 'dialer failed');
    }
    return true;
  }
}

void main() {
  late UrlLauncherPlatform originalPlatform;
  late _FakeUrlLauncherPlatform fakePlatform;

  setUp(() {
    originalPlatform = UrlLauncherPlatform.instance;
    fakePlatform = _FakeUrlLauncherPlatform();
    UrlLauncherPlatform.instance = fakePlatform;
  });

  tearDown(() {
    UrlLauncherPlatform.instance = originalPlatform;
  });

  test('ignores empty and whitespace-only phone numbers', () async {
    await launchPhoneDialer('');
    await launchPhoneDialer('   ');

    expect(fakePlatform.checkedUrls, isEmpty);
    expect(fakePlatform.launchedUrls, isEmpty);
  });

  test('launches tel URI when platform supports it', () async {
    fakePlatform.canLaunchResult = true;

    await launchPhoneDialer('+919876543210');

    expect(fakePlatform.checkedUrls, ['tel:+919876543210']);
    expect(fakePlatform.launchedUrls, ['tel:+919876543210']);
  });

  test('does not launch tel URI when platform reports unsupported', () async {
    fakePlatform.canLaunchResult = false;

    await launchPhoneDialer('+919876543210');

    expect(fakePlatform.checkedUrls, ['tel:+919876543210']);
    expect(fakePlatform.launchedUrls, isEmpty);
  });

  test('catches platform errors silently when canLaunch or launchUrl throws',
      () async {
    fakePlatform.throwOnCanLaunch = true;
    await expectLater(launchPhoneDialer('+919876543210'), completes);

    fakePlatform.throwOnCanLaunch = false;
    fakePlatform.throwOnLaunch = true;
    await expectLater(launchPhoneDialer('+919876543210'), completes);
  });
}
