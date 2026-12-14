import 'package:flutter_test/flutter_test.dart';
import 'package:tenet_pg_portal/core/config/app_features.dart';
import 'package:tenet_pg_portal/core/config/regional_profile.dart';
import 'package:tenet_pg_portal/features/shared/widgets/portal_widgets.dart';

void main() {
  tearDown(() {
    RegionalProfile.active = RegionalProfile.defaultProfile;
  });

  group('RegionalProfile', () {
    test('defaults to IN profile and preserves rupee formatting', () {
      expect(RegionalProfile.active.countryCode, 'IN');
      expect(RegionalProfile.active.currency, 'INR');
      expect(formatMoney(12500), '₹12,500');
      expect(RegionalProfile.active.normalizePhone('9876543210'), '+919876543210');
      expect(RegionalProfile.active.isValidPhone('9876543210'), isTrue);
      expect(RegionalProfile.active.isValidPhone('12345'), isFalse);
    });

    test('hydrates US profile from AppFeatures.fromJson and formats USD and +1 phones', () {
      final features = AppFeatures.fromJson({
        'pgName': 'Mission Loft',
        'regional': {
          'preset': 'US',
          'countryCode': 'US',
          'locale': 'en-US',
          'currency': 'USD',
          'callingCode': '+1',
          'phoneValidationMode': 'country',
          'postalCodeLabel': 'ZIP Code',
          'postalCodePlaceholder': '94107',
          'allowedIdentityDocTypes': ['driving_license', 'passport', 'ssn_last4'],
          'defaultIdentityDocType': 'driving_license',
        },
      });

      expect(features.regional.countryCode, 'US');
      expect(RegionalProfile.active.currency, 'USD');
      expect(formatMoney(12500), r'$12,500');
      expect(formatMoney(1250.5), r'$1,250.50');
      expect(RegionalProfile.active.normalizePhone('4155550199'), '+14155550199');
      expect(RegionalProfile.active.isValidPhone('4155550199'), isTrue);
      expect(RegionalProfile.active.defaultIdentityDocType, 'driving_license');
      expect(RegionalProfile.identityDocLabel('ssn_last4'), 'SSN (Last 4)');
    });

    test('hydrates GB profile and formats GBP and +44 phones', () {
      AppFeatures.fromJson({
        'regional': {
          'preset': 'GB',
          'countryCode': 'GB',
          'locale': 'en-GB',
          'currency': 'GBP',
          'callingCode': '+44',
          'phoneValidationMode': 'e164',
          'allowedIdentityDocTypes': ['passport', 'driving_license'],
          'defaultIdentityDocType': 'passport',
        },
      });

      expect(formatMoney(950), '£950');
      expect(RegionalProfile.active.normalizePhone('07700900123'), '+447700900123');
      expect(RegionalProfile.active.isValidPhone('+447700900123'), isTrue);
      expect(RegionalProfile.active.isValidPhone('+14155550199'), isTrue);
      expect(
        RegionalProfile.active.phoneErrorMessage,
        'Must be a valid E.164 phone number (e.g. +44 followed by subscriber digits)',
      );
    });

    test('resolves canonical identity document labels and dynamic currency symbols', () {
      expect(RegionalProfile.identityDocLabel('aadhaar'), 'Masked Aadhaar Card');
      expect(RegionalProfile.identityDocLabel('voter_id'), 'Voter ID');
      expect(RegionalProfile.identityDocLabel('national_id'), 'National ID');
      expect(RegionalProfile.identityDocLabel('ssn_last4'), 'SSN (Last 4)');
      expect(RegionalProfile.identityDocLabel('custom_doc'), 'custom doc');
      expect(
        RegionalProfile.defaultProfile.phoneErrorMessage,
        'Must be a valid Indian mobile number (+91 followed by 10 digits)',
      );

      const jpProfile = RegionalProfile(
        preset: 'INTL',
        countryCode: 'JP',
        locale: 'ja-JP',
        currency: 'JPY',
        callingCode: '+81',
        phoneValidationMode: 'e164',
      );
      expect(jpProfile.currencySymbol, '¥');
      expect(jpProfile.phoneHint, '+81 7000 000000');
    });
  });
}
