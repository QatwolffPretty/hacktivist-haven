import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  knownRoles,
  hasRoute,
  firstDashboard,
  emailValue,
  loginPassword,
  newPassword
} from '../src/lib/auth/policy.ts';

import {
  parsePrice,
  parseSection,
  parsePage,
  isAdminRoute,
  parseUuid
} from '../src/lib/admin/policy.ts';

import { formatPrice } from '../src/lib/programmes.ts';

test('discard unknown roles and prioritize only actual assignments', () => {
  assert.deepEqual(
    knownRoles(['GUARDIAN', 'SUPER_ADMIN_FAKE', 'STUDENT', 'STUDENT']),
    ['STUDENT', 'GUARDIAN']
  );

  assert.equal(
    firstDashboard(['STUDENT', 'SUPER_ADMIN']),
    '/dashboard/super-admin'
  );

  assert.equal(firstDashboard([]), null);
});

test('roles never implicitly inherit other workspace access', () => {
  assert.equal(hasRoute(['STUDENT'], 'admin'), false);
  assert.equal(hasRoute(['INSTRUCTOR'], 'tutor'), true);
  assert.equal(hasRoute(['GUARDIAN'], 'student'), false);
  assert.equal(hasRoute(['SUPER_ADMIN'], 'admin'), false);
});

test('form validation rejects malformed or oversized values', () => {
  assert.equal(
    emailValue(' Learner@Example.Test '),
    'learner@example.test'
  );

  assert.equal(emailValue('not an email'), null);
  assert.equal(emailValue('x'.repeat(255) + '@x.test'), null);
  assert.equal(loginPassword(''), null);
  assert.equal(loginPassword('x'.repeat(257)), null);
  assert.equal(newPassword('short', 'short'), null);

  assert.equal(
    newPassword('mismatch-password', 'different-password'),
    null
  );

  assert.equal(
    newPassword('🔒'.repeat(19), '🔒'.repeat(19)),
    null
  );

  assert.equal(
    newPassword('Safe-fixture-only!', 'Safe-fixture-only!'),
    'Safe-fixture-only!'
  );
});

test('exact MYR input converts to integer sen', () => {
  const valid = [
    ['199', 19900],
    ['129.90', 12990],
    ['0', 0],
    ['0.01', 1],
    ['19.9', 1990],
    ['21474836.47', 2147483647]
  ];

  for (const [value, sen] of valid) {
    assert.equal(parsePrice(value), sen);
  }

  const invalid = [
    '-1', '2e4', '1.234', '1,000', '',
    null, 123, '21474836.48', 'NaN',
    ' 199', '100000000'
  ];

  for (const value of invalid) {
    assert.equal(parsePrice(value), null);
  }
});

test('strict route, section, UUID and page inputs', () => {
  assert.equal(isAdminRoute('admin'), true);
  assert.equal(isAdminRoute('super-admin'), true);
  assert.equal(isAdminRoute('student'), false);
  assert.equal(parseSection(undefined), 'overview');
  assert.equal(parseSection(['pricing']), null);
  assert.equal(parseSection('unknown'), null);
  assert.equal(parsePage('2'), 2);
  assert.equal(parsePage('-1'), 1);
  assert.equal(parsePage('0'), 1);
  assert.equal(parsePage('99999'), 10000);

  assert.equal(
    parseUuid('00000000-0000-4000-8000-000000000001'),
    '00000000-0000-4000-8000-000000000001'
  );

  assert.equal(parseUuid('anything'), null);
});

const prices = [
  [19900, '199'],
  [12900, '129'],
  [9900, '99'],
  [5000, '50'],
  [2900, '29'],
  [2000, '20'],
  [12345, '123.45'],
  [0, '0']
];

for (const [sen, ringgit] of prices) {
  test('formats ' + sen + ' sen as RM ' + ringgit, () => {
    assert.equal(
      formatPrice(sen).replace(/\s/g, ''),
      'RM' + ringgit
    );
  });
}

test('unavailable amount is not a real price', () => {
  assert.equal(formatPrice(undefined), '—');
});
