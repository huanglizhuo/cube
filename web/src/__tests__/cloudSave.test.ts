import { beforeEach, describe, expect, it } from 'vitest';
import {
  buildCloudSaveUrl,
  getCloudCredential,
  getLatestCloudSaveForPuzzle,
  parseCloudSaveLocation,
  saveCloudCredential,
} from '../storage/cloudSave';
import { clearFallbackStorage } from '../storage/db';

describe('cloudSave URL helpers', () => {
  it('parses /s/<id> paths with and without #edit=<token>', () => {
    expect(parseCloudSaveLocation('/s/AbCdEf123456', '')).toEqual({
      id: 'AbCdEf123456',
    });
    expect(parseCloudSaveLocation('/s/AbCdEf123456/', '')).toEqual({
      id: 'AbCdEf123456',
    });
    expect(
      parseCloudSaveLocation('/s/AbCdEf123456', '#edit=deadbeef01234567deadbeef01234567'),
    ).toEqual({
      id: 'AbCdEf123456',
      editToken: 'deadbeef01234567deadbeef01234567',
    });
    expect(
      parseCloudSaveLocation('/s/my_save-01', '#foo=bar&edit=tokenXYZ'),
    ).toEqual({
      id: 'my_save-01',
      editToken: 'tokenXYZ',
    });
  });

  it('rejects non-save paths and malformed IDs', () => {
    expect(parseCloudSaveLocation('/', '')).toBeNull();
    expect(parseCloudSaveLocation('/s/', '')).toBeNull();
    expect(parseCloudSaveLocation('/s/abc', '')).toBeNull();
    expect(parseCloudSaveLocation('/s/AbCdEf123456/extra', '')).toBeNull();
    expect(parseCloudSaveLocation('/puzzles/4-3-3_3.mc4d', '')).toBeNull();
  });

  it('builds clean read-only and owner cloud save URLs', () => {
    expect(buildCloudSaveUrl('https://cube.clothpath.com', 'AbCdEf123456')).toBe(
      'https://cube.clothpath.com/s/AbCdEf123456',
    );
    expect(buildCloudSaveUrl('https://cube.clothpath.com/', 'AbCdEf123456')).toBe(
      'https://cube.clothpath.com/s/AbCdEf123456',
    );
    expect(
      buildCloudSaveUrl('https://cube.clothpath.com', 'AbCdEf123456', 'secret123'),
    ).toBe('https://cube.clothpath.com/s/AbCdEf123456#edit=secret123');
  });
});

describe('cloudSave credential storage round-trip', () => {
  beforeEach(() => {
    clearFallbackStorage();
  });

  it('saves, reads, and looks up latest credential per puzzle', async () => {
    expect(await getCloudCredential('saveOne12345')).toBeNull();
    expect(await getLatestCloudSaveForPuzzle('4-3-3_3.mc4d')).toBeNull();

    await saveCloudCredential('saveOne12345', 'token_one', '4-3-3_3.mc4d');
    const c1 = await getCloudCredential('saveOne12345');
    expect(c1?.id).toBe('saveOne12345');
    expect(c1?.editToken).toBe('token_one');
    expect(c1?.puzzleFile).toBe('4-3-3_3.mc4d');

    await new Promise((r) => setTimeout(r, 5));
    await saveCloudCredential('saveTwo12345', 'token_two', '4-3-3_3.mc4d');
    await saveCloudCredential('saveOther123', 'token_other', '4-3-3_2.mc4d');

    const latest3 = await getLatestCloudSaveForPuzzle('4-3-3_3.mc4d');
    expect(latest3?.id).toBe('saveTwo12345');
    expect(latest3?.editToken).toBe('token_two');

    const latest2 = await getLatestCloudSaveForPuzzle('4-3-3_2.mc4d');
    expect(latest2?.id).toBe('saveOther123');
    expect(latest2?.editToken).toBe('token_other');
  });
});
