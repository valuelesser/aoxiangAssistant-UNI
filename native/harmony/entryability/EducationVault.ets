import { common } from '@kit.AbilityKit';
import { util } from '@kit.ArkTS';
import { cryptoFramework } from '@kit.CryptoArchitectureKit';
import { preferences } from '@kit.ArkData';
import { huks } from '@kit.UniversalKeystoreKit';

const KEY = 'aoxiang.education.account.v1';
const VALUE = 'verified-account';
const base64 = new util.Base64Helper();
const aad = new util.TextEncoder().encodeInto(KEY);

export interface EducationAccount {
  username: string;
  password: string;
  token: string;
}

let memoryAccount: EducationAccount | undefined;
let revision = 0;

function store(context: common.UIAbilityContext): preferences.Preferences {
  return preferences.getPreferencesSync(context, { name: 'education-account' });
}

export function deviceId(context: common.UIAbilityContext): string {
  const prefs = store(context);
  const stored = prefs.getSync('installation-id', '') as string;
  if (/^[0-9a-f]{32}$/.test(stored)) return stored;
  const bytes = cryptoFramework.createRandom().generateRandomSync(16).data;
  const id = Array.from(bytes, (byte: number) => byte.toString(16).padStart(2, '0')).join('');
  prefs.putSync('installation-id', id);
  prefs.flushSync();
  return id;
}

function properties(purpose: huks.HuksKeyPurpose): huks.HuksParam[] {
  return [
    { tag: huks.HuksTag.HUKS_TAG_ALGORITHM, value: huks.HuksKeyAlg.HUKS_ALG_AES },
    { tag: huks.HuksTag.HUKS_TAG_KEY_SIZE, value: huks.HuksKeySize.HUKS_AES_KEY_SIZE_256 },
    { tag: huks.HuksTag.HUKS_TAG_PURPOSE, value: purpose },
    { tag: huks.HuksTag.HUKS_TAG_BLOCK_MODE, value: huks.HuksCipherMode.HUKS_MODE_GCM },
    { tag: huks.HuksTag.HUKS_TAG_PADDING, value: huks.HuksKeyPadding.HUKS_PADDING_NONE }
  ];
}

async function crypt(
  purpose: huks.HuksKeyPurpose, nonce: Uint8Array, data: Uint8Array, tag?: Uint8Array
): Promise<Uint8Array> {
  const params = properties(purpose);
  params.push({ tag: huks.HuksTag.HUKS_TAG_NONCE, value: nonce },
    { tag: huks.HuksTag.HUKS_TAG_ASSOCIATED_DATA, value: aad });
  if (tag) params.push({ tag: huks.HuksTag.HUKS_TAG_AE_TAG, value: tag });
  const session = await huks.initSession(KEY, { properties: params });
  try {
    const result = await huks.finishSession(session.handle, { properties: params, inData: data });
    if (!result.outData) throw new Error('HUKS returned no data');
    const separate = result.properties?.find(item => item.tag === huks.HuksTag.HUKS_TAG_AE_TAG)?.value;
    if (purpose !== huks.HuksKeyPurpose.HUKS_KEY_PURPOSE_ENCRYPT || result.outData.length === data.length + 16) {
      return result.outData;
    }
    if (!(separate instanceof Uint8Array) || separate.length !== 16 || result.outData.length !== data.length) {
      throw new Error('HUKS returned incomplete authentication data');
    }
    const ciphertext = new Uint8Array(data.length + 16);
    ciphertext.set(result.outData);
    ciphertext.set(separate, data.length);
    return ciphertext;
  } catch {
    await huks.abortSession(session.handle, { properties: [] }).catch(() => {});
    throw new Error('HUKS operation failed');
  }
}

export async function readAccount(context: common.UIAbilityContext): Promise<EducationAccount | undefined> {
  if (memoryAccount) return memoryAccount;
  const generation = revision;
  try {
    const value = store(context).getSync(VALUE, '') as string;
    if (!value || value.length > 24000) return;
    const parts = value.split('.');
    if (parts.length !== 3 || parts[0] !== '1') return;
    const nonce = base64.decodeSync(parts[1]);
    const ciphertext = base64.decodeSync(parts[2]);
    if (nonce.length !== 12 || ciphertext.length <= 16) return;
    const boundary = ciphertext.length - 16;
    const plaintext = await crypt(huks.HuksKeyPurpose.HUKS_KEY_PURPOSE_DECRYPT,
      nonce, ciphertext.slice(0, boundary), ciphertext.slice(boundary));
    try {
      const account = JSON.parse(util.TextDecoder.create('utf-8').decodeToString(plaintext)) as EducationAccount;
      if (generation !== revision || typeof account.username !== 'string' || !account.username
        || typeof account.password !== 'string' || !account.password || typeof account.token !== 'string') return;
      memoryAccount = account;
      return account;
    } finally {
      plaintext.fill(0);
    }
  } catch {
    return;
  }
}

export async function saveAccount(context: common.UIAbilityContext, account: EducationAccount): Promise<boolean> {
  const generation = ++revision;
  memoryAccount = account;
  const plaintext = new util.TextEncoder().encodeInto(JSON.stringify(account));
  try {
    if (!await huks.hasKeyItem(KEY, { properties: [] })) {
      await huks.generateKeyItem(KEY, { properties: properties(
        huks.HuksKeyPurpose.HUKS_KEY_PURPOSE_ENCRYPT | huks.HuksKeyPurpose.HUKS_KEY_PURPOSE_DECRYPT
      ) });
    }
    const nonce = cryptoFramework.createRandom().generateRandomSync(12).data;
    const encrypted = await crypt(huks.HuksKeyPurpose.HUKS_KEY_PURPOSE_ENCRYPT, nonce, plaintext);
    if (generation !== revision) return false;
    const prefs = store(context);
    prefs.putSync(VALUE, `1.${base64.encodeToStringSync(nonce)}.${base64.encodeToStringSync(encrypted)}`);
    prefs.flushSync();
    return true;
  } catch {
    return false;
  } finally {
    plaintext.fill(0);
  }
}

export function clearAccount(context: common.UIAbilityContext): void {
  revision++;
  memoryAccount = undefined;
  const prefs = store(context);
  prefs.deleteSync(VALUE);
  prefs.flushSync();
}
