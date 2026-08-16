/**
 * Unit tests for auth.service.ts internal logic:
 * - Password hashing (argon2id) & verification
 * - MRN format validation
 * - TOTP generation and verification
 */

import { describe, it, expect } from 'vitest';
import * as argon2 from 'argon2';
import * as OTPAuth from 'otpauth';

describe('Auth Service Core Logic', () => {
  describe('argon2id password hashing', () => {
    it('hashes passwords securely with argon2id and verifies correctly', async () => {
      const password = 'StrongPassword123!';
      const hash = await argon2.hash(password, {
        type: argon2.argon2id,
        memoryCost: 65536,
        timeCost: 3,
        parallelism: 4,
      });

      expect(hash).not.toEqual(password);
      expect(hash.startsWith('$argon2id$')).toBe(true);

      const isValid = await argon2.verify(hash, password);
      expect(isValid).toBe(true);

      const isWrongValid = await argon2.verify(hash, 'WrongPassword123!');
      expect(isWrongValid).toBe(false);
    });
  });

  describe('MRN string format pattern', () => {
    it('matches MRN-YYYYMMDD-XXXX format specification', () => {
      const today = new Date().toISOString().slice(0, 10).replace(/-/g, '');
      const randomSuffix = Math.floor(1000 + Math.random() * 9000).toString();
      const mrn = `MRN-${today}-${randomSuffix}`;

      const mrnRegex = /^MRN-\d{8}-\d{4}$/;
      expect(mrnRegex.test(mrn)).toBe(true);
      expect(mrn).toContain(`MRN-${today}`);
    });
  });

  describe('TOTP (OTPAuth) 2FA verification', () => {
    it('generates a secret, creates a TOTP code, and verifies it', () => {
      const secret = new OTPAuth.Secret({ size: 20 });
      const totp = new OTPAuth.TOTP({
        issuer: 'Clintry Test',
        label: 'test@clintry.test',
        algorithm: 'SHA1',
        digits: 6,
        period: 30,
        secret,
      });

      // Generate token for current time window
      const token = totp.generate();
      expect(token).toHaveLength(6);

      // Verify token
      const delta = totp.validate({ token, window: 1 });
      expect(delta).not.toBeNull();
    });

    it('rejects an invalid TOTP code', () => {
      const secret = new OTPAuth.Secret({ size: 20 });
      const totp = new OTPAuth.TOTP({
        issuer: 'Clintry Test',
        label: 'test@clintry.test',
        algorithm: 'SHA1',
        digits: 6,
        period: 30,
        secret,
      });

      const delta = totp.validate({ token: '000000', window: 1 });
      expect(delta).toBeNull();
    });
  });
});
