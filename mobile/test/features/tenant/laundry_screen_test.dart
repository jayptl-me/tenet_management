import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mocktail/mocktail.dart';
import 'package:tenet_pg_portal/core/models/user.dart';
import 'package:tenet_pg_portal/features/auth/providers/auth_provider.dart';
import 'package:tenet_pg_portal/features/shared/widgets/portal_widgets.dart';
import 'package:tenet_pg_portal/features/tenant/data/tenant_repository.dart';
import 'package:tenet_pg_portal/features/tenant/presentation/laundry_screen.dart';

class MockTenantRepository extends Mock implements TenantRepository {}

class AuthNotifierMock extends StateNotifier<AuthState>
    implements AuthNotifier {
  AuthNotifierMock(super.initialState);

  @override
  Future<void> restore() async {}

  @override
  Future<void> login(String email, String password) async {}

  @override
  Future<void> refreshUser() async {}

  @override
  Future<String?> ensureTenantId() async => state.user?.tenantId;

  @override
  Future<void> logout() async {}
}

void main() {
  testWidgets('the next-slot card can cancel itself', (tester) async {
    final repo = MockTenantRepository();
    final now = DateTime.now();
    final past = now.subtract(const Duration(days: 1));
    final future = now.add(const Duration(days: 1));
    String date(DateTime value) =>
        '${value.year.toString().padLeft(4, '0')}-${value.month.toString().padLeft(2, '0')}-${value.day.toString().padLeft(2, '0')}';

    when(() => repo.laundrySlots()).thenAnswer((_) async => [
          {
            '_id': 'past-slot',
            'slotDate': date(past),
            'slotTime': '09:00',
            'status': 'confirmed',
          },
          {
            '_id': 'next-slot',
            'slotDate': date(future),
            'slotTime': '09:00',
            'status': 'booked',
          },
        ]);

    await tester.pumpWidget(ProviderScope(
      overrides: [
        tenantRepositoryProvider.overrideWithValue(repo),
        authProvider.overrideWith((ref) => AuthNotifierMock(
              const AuthState(
                user: AppUser(
                  id: 'u-1',
                  name: 'Test Tenant',
                  email: 'tenant@pg.com',
                  phone: '+919876543210',
                  role: AppRole.tenant,
                  isActive: true,
                  tenantId: 'tenant-100',
                ),
                isLoading: false,
              ),
            )),
      ],
      child: const MaterialApp(home: TenantLaundryScreen()),
    ));
    await tester.pumpAndSettle();

    final nextCard = find.ancestor(
      of: find.text('Your next laundry slot'),
      matching: find.byType(Card),
    );
    expect(
      find.descendant(of: nextCard, matching: find.byTooltip('Cancel slot')),
      findsOneWidget,
    );
    expect(
      find.descendant(
          of: find.byType(ListCard), matching: find.byTooltip('Cancel slot')),
      findsNothing,
    );
  });
}
