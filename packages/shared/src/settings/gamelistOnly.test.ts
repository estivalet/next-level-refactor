import { describe, expect, it } from 'vitest';
import { SystemSettingsSchema } from './schema.ts';

describe('games only from a gamelist (FR-LIB-11, US-C15)', () => {
  it('FR-LIB-11: off by default; a system can turn it on', () => {
    expect(SystemSettingsSchema.parse({}).gamelistOnly).toBeUndefined();
    expect(SystemSettingsSchema.parse({ gamelistOnly: true }).gamelistOnly).toBe(true);
    expect(SystemSettingsSchema.safeParse({ gamelistOnly: 'yes' }).success).toBe(false);
  });
});
