import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:tenet_pg_portal/core/config/app_features.dart';
import 'package:tenet_pg_portal/core/config/regional_profile.dart';
import 'package:tenet_pg_portal/core/config/regional_profile_data.g.dart';
import 'package:tenet_pg_portal/features/shared/widgets/portal_widgets.dart';

class _StubAppFeaturesNotifier extends StateNotifier<AsyncValue<AppFeatures>>
    implements AppFeaturesNotifier {
  _StubAppFeaturesNotifier(AppFeatures initial)
      : super(AsyncValue.data(initial));

  void emit(AppFeatures next) {
    state = AsyncValue.data(next);
  }

  @override
  Future<void> load() async {}
}

void main() {
  tearDown(() {
    RegionalProfile.active = RegionalProfile.defaultProfile;
  });

  group('RegionalProfile', () {
    test('defaults to IN profile and preserves rupee formatting', () {
      expect(RegionalProfile.active.countryCode, 'IN');
      expect(RegionalProfile.active.currency, 'INR');
      expect(RegionalProfile.active.postalCodePattern, r'^\d{6}$');
      expect(RegionalProfile.active.taxIdLabels.primary, 'GST Number');
      expect(RegionalProfile.active.taxIdLabels.secondary, 'PAN Number');
      expect(
        RegionalProfile.active.localAuthority.label,
        'Local Police Jurisdiction',
      );
      expect(
        RegionalProfile.active.localAuthority.statutoryNote,
        'For Mandatory Police Submission (Under Sec 223 BNS & State Police Tenant Directives)',
      );
      expect(formatMoney(12500), '₹12,500');
      expect(
        RegionalProfile.active.normalizePhone('9876543210'),
        '+919876543210',
      );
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
      expect(
        RegionalProfile.active.allowedIdentityDocTypes,
        ['driving_license', 'passport', 'ssn_last4'],
      );
      // Missing fields inherit US preset defaults from generated regionalPresets.
      expect(RegionalProfile.active.postalCodePattern, r'^\d{5}(-\d{4})?$');
      expect(RegionalProfile.active.taxIdLabels.primary, 'EIN / Tax ID');
      expect(RegionalProfile.active.taxIdLabels.secondary, 'State Tax ID');
      expect(RegionalProfile.active.localAuthority.label, 'Local Authority');
      expect(
        RegionalProfile.active.localAuthority.statutoryNote,
        'Resident Registration & Verification Record',
      );
    });

    test('hydrates GB profile and parses postalCodePattern, taxIdLabels, and localAuthority', () {
      final features = AppFeatures.fromJson({
        'regional': {
          'preset': 'GB',
          'countryCode': 'GB',
          'locale': 'en-GB',
          'currency': 'GBP',
          'callingCode': '+44',
          'phoneValidationMode': 'e164',
          'postalCodePattern': r'^[A-Z]{1,2}\d[A-Z\d]?\s?\d[A-Z]{2}$',
          'taxIdLabels': {
            'primary': 'UK VAT ID',
            'secondary': 'Companies House No.',
          },
          'localAuthority': {
            'label': 'Camden Council',
            'authorityName': 'London Borough of Camden',
            'statutoryNote': 'Right to Rent verification under Immigration Act 2014',
          },
          'allowedIdentityDocTypes': ['passport', 'driving_license'],
          'defaultIdentityDocType': 'passport',
        },
      });

      expect(formatMoney(950), '£950');
      expect(RegionalProfile.active.normalizePhone('07700900123'), '+447700900123');
      expect(RegionalProfile.active.isValidPhone('+447700900123'), isTrue);
      expect(RegionalProfile.active.isValidPhone('+14155550199'), isTrue);
      expect(
        features.regional.postalCodePattern,
        r'^[A-Z]{1,2}\d[A-Z\d]?\s?\d[A-Z]{2}$',
      );
      expect(features.regional.taxIdLabels.primary, 'UK VAT ID');
      expect(features.regional.taxIdLabels.secondary, 'Companies House No.');
      expect(features.regional.localAuthority.label, 'Camden Council');
      expect(
        features.regional.localAuthority.authorityName,
        'London Borough of Camden',
      );
      expect(
        features.regional.localAuthority.statutoryNote,
        'Right to Rent verification under Immigration Act 2014',
      );
    });

    test('defaults to IN preset when GET /app-config omits regional', () {
      final features = AppFeatures.fromJson({'pgName': 'Legacy Property'});
      expect(features.regional.preset, 'IN');
      expect(features.regional.countryCode, 'IN');
      expect(features.regional.defaultIdentityDocType, 'aadhaar');
    });

    test('maps all seven canonical identity doc types without raw underscore keys', () {
      expect(allIdentityDocTypes, hasLength(7));
      expect(
        allIdentityDocTypes,
        const [
          'aadhaar',
          'passport',
          'voter_id',
          'driving_license',
          'national_id',
          'residence_permit',
          'ssn_last4',
        ],
      );
      expect(RegionalProfile.identityDocLabel('aadhaar'), 'Masked Aadhaar Card');
      expect(RegionalProfile.identityDocLabel('passport'), 'Passport');
      expect(RegionalProfile.identityDocLabel('voter_id'), 'Voter ID');
      expect(
        RegionalProfile.identityDocLabel('driving_license'),
        'Driving License',
      );
      expect(RegionalProfile.identityDocLabel('national_id'), 'National ID');
      expect(
        RegionalProfile.identityDocLabel('residence_permit'),
        'Residence Permit',
      );
      expect(RegionalProfile.identityDocLabel('ssn_last4'), 'SSN (Last 4)');
      for (final docType in allIdentityDocTypes) {
        expect(RegionalProfile.identityDocLabel(docType), isNot(contains('_')));
      }
    });

    test('formats unknown identity doc keys by replacing underscores with spaces', () {
      expect(
        RegionalProfile.identityDocLabel('custom_resident_permit'),
        'custom resident permit',
      );
    });

    test('matches TypeScript phoneHint and phoneErrorMessage across presets', () {
      final inProfile = RegionalProfile.fromPreset('IN');
      final usProfile = RegionalProfile.fromPreset('US');
      final gbProfile = RegionalProfile.fromPreset('GB');
      final intlProfile = RegionalProfile.fromPreset('INTL');

      expect(inProfile.phoneHint, '+91 98765 43210');
      expect(usProfile.phoneHint, '+1 415 555 0199');
      expect(gbProfile.phoneHint, '+44 7700 900123');
      expect(intlProfile.phoneHint, '+44 7000 000000');

      expect(
        inProfile.phoneErrorMessage,
        'Must be a valid Indian mobile number (+91 followed by 10 digits)',
      );
      expect(
        usProfile.phoneErrorMessage,
        'Must be a valid E.164 phone number (e.g. +1 followed by subscriber digits)',
      );
      expect(
        gbProfile.phoneErrorMessage,
        'Must be a valid E.164 phone number (e.g. +44 followed by subscriber digits)',
      );
    });

    test('passes every shared phone normalization and validation vector from regional.json', () {
      expect(regionalPhoneTestVectors, isNotEmpty);
      for (final vector in regionalPhoneTestVectors) {
        final profile = RegionalProfile.fromPreset(vector.preset);
        expect(
          profile.normalizePhone(vector.input),
          vector.expectedNormalized,
          reason:
              '[${vector.preset}] ${vector.description}: normalizePhone("${vector.input}")',
        );
        expect(
          profile.isValidPhone(vector.input),
          vector.expectedValid,
          reason:
              '[${vector.preset}] ${vector.description}: isValidPhone("${vector.input}")',
        );
      }
    });

    test('regionalProfileProvider reacts to appFeaturesProvider updates and syncs RegionalProfile.active', () {
      final notifier = _StubAppFeaturesNotifier(const AppFeatures());
      final container = ProviderContainer(
        overrides: [
          appFeaturesProvider.overrideWith((ref) => notifier),
        ],
      );
      addTearDown(container.dispose);

      expect(container.read(regionalProfileProvider).countryCode, 'IN');

      final usFeatures = AppFeatures(
        regional: RegionalProfile.fromPreset('US'),
      );
      notifier.emit(usFeatures);

      expect(container.read(regionalProfileProvider).countryCode, 'US');
      expect(RegionalProfile.active.countryCode, 'US');
    });
  });
}
