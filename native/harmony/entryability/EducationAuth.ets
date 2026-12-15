import { util } from '@kit.ArkTS';
import { http } from '@kit.NetworkKit';

const TOKEN_ORIGIN = 'https://token.nwpu.edu.cn';
const ATTEST_ORIGIN = 'https://uis.nwpu.edu.cn/attest';
const LEARN_ORIGIN = 'https://axxt.nwpu.edu.cn';
const USER_AGENT = 'Mozilla/5.0 (Linux; Android 13; M2012K11AC) AppleWebKit/537.36 ' +
  '(KHTML, like Gecko) Chrome/108.0.5359.128 Mobile Safari/537.36';

interface AuthData {
  state?: string;
  need?: boolean;
  gid?: string;
  securePhone?: string;
  result?: string;
  idToken?: string;
  userToken?: string;
}

interface AuthReply {
  data?: AuthData;
  success?: boolean;
  code?: string | number;
  message?: string;
  msg?: string;
  error?: string;
}

export interface SmsChallenge {
  state: string;
  gid: string;
  maskedPhone: string;
  startedAt: number;
}

export interface PasswordLogin {
  state: string;
  challenge?: SmsChallenge;
}

interface JwtPayload {
  exp?: number;
}

export class EducationAuthError extends Error {}

async function request(url: string, method: http.RequestMethod, body?: string, token?: string): Promise<AuthReply> {
  const request = http.createHttp();
  const header: Record<string, string> = { 'Accept': 'application/json', 'User-Agent': USER_AGENT };
  if (body !== undefined) header['Content-Type'] = 'application/json; charset=utf-8';
  if (token) header['x-cas-token'] = token;
  try {
    const response = await request.request(url, {
      method,
      header,
      extraData: body,
      expectDataType: http.HttpDataType.STRING,
      usingCache: false,
      connectTimeout: 15000,
      readTimeout: 15000,
      maxRedirects: 0
    });
    if (typeof response.result !== 'string' || response.result.length > 1000000) {
      throw new Error('Invalid authentication response');
    }
    const reply = JSON.parse(response.result) as AuthReply;
    if (response.responseCode >= 200 && response.responseCode < 300) return reply;
    if (response.responseCode === 401 || response.responseCode === 403) {
      return { code: response.responseCode, message: reply.message };
    }
    throw new Error('Authentication request failed');
  } finally {
    request.destroy();
  }
}

let lockedUntil = 0;
export function checkAccountLock(): void {
  if (Date.now() < lockedUntil) throw new EducationAuthError('账号已被锁定，请在校方页面解锁后重试。');
}

function checkReplyLock(reply: AuthReply): void {
  const message = String(reply.message ?? reply.msg ?? reply.error ?? '');
  if (/用户账号锁定|(?:账号|账户)(?:已被|已)锁定|account has been locked|too many failed login attempts/i.test(message)) {
    lockedUntil = Date.now() + 600000;
    checkAccountLock();
  }
}

export async function startLogin(username: string, password: string, installation: string): Promise<PasswordLogin> {
  checkAccountLock();
  const reply = await request(`${TOKEN_ORIGIN}/mfa/detect?username=${encodeURIComponent(username)}` +
    `&deviceId=${encodeURIComponent(installation)}&password=${encodeURIComponent(password)}`, http.RequestMethod.POST);
  checkReplyLock(reply);
  const state = reply.data?.state;
  if (typeof state !== 'string' || !state) throw new EducationAuthError('账号或密码验证未通过。');
  if (!reply.data?.need) return { state };
  const init = await request(`${TOKEN_ORIGIN}/mfa/initByType/securephone?state=${encodeURIComponent(state)}`,
    http.RequestMethod.GET);
  checkReplyLock(init);
  const gid = init.data?.gid;
  if (typeof gid !== 'string' || !gid) throw new EducationAuthError('无法初始化短信验证，请使用校方网页登录。');
  const sent = await request(`${ATTEST_ORIGIN}/api/guard/securephone/send`, http.RequestMethod.POST, JSON.stringify({ gid }));
  checkReplyLock(sent);
  if (sent.success === false || sent.code === 401 || sent.code === 403) {
    throw new EducationAuthError('短信发送失败，请使用校方网页登录。');
  }
  const phone = init.data?.securePhone;
  const maskedPhone = typeof phone === 'string' && /^[\d*+\s-]{3,30}$/.test(phone) && phone.includes('*') ? phone : '';
  return { state, challenge: { state, gid, maskedPhone, startedAt: Date.now() } };
}

export async function validateSms(challenge: SmsChallenge, code: string): Promise<void> {
  checkAccountLock();
  const reply = await request(`${ATTEST_ORIGIN}/api/guard/securephone/valid`, http.RequestMethod.POST,
    JSON.stringify({ gid: challenge.gid, code }));
  checkReplyLock(reply);
  if (String(reply.data?.result ?? '').toLowerCase() !== 'ok') throw new EducationAuthError('短信验证码错误或已失效。');
}

export async function obtainToken(username: string, password: string, installation: string, state: string): Promise<string> {
  checkAccountLock();
  // Keep the upstream service's client and platform identifiers for its mobile authentication route.
  const reply = await request(`${TOKEN_ORIGIN}/password/passwordLogin?username=${encodeURIComponent(username)}` +
    `&password=${encodeURIComponent(password)}&appId=com.lantu.MobileCampus.nwpu&geo=` +
    `&deviceId=${encodeURIComponent(installation)}&osType=android&clientId=aoxiang-assistant` +
    `&mfaState=${encodeURIComponent(state)}`, http.RequestMethod.POST);
  checkReplyLock(reply);
  const token = reply.data?.idToken || reply.data?.userToken;
  if (typeof token !== 'string' || !usableToken(token)) throw new EducationAuthError('未取得有效统一会话，请使用校方网页登录。');
  return token;
}

export async function validateToken(token: string): Promise<boolean> {
  const reply = await request(`${LEARN_ORIGIN}/third-api/v1/learn-space/semester/list`, http.RequestMethod.GET,
    undefined, token);
  checkReplyLock(reply);
  return reply.success === true;
}

export function usableToken(token: string): boolean {
  if (token.length > 4096 || !/^[\w-]+\.[\w-]+\.[\w-]+$/.test(token)) return false;
  try {
    const payload = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const text = util.TextDecoder.create('utf-8').decodeToString(
      new util.Base64Helper().decodeSync(payload.padEnd(Math.ceil(payload.length / 4) * 4, '=')));
    const exp = (JSON.parse(text) as JwtPayload).exp;
    return typeof exp === 'number' && exp > Date.now() / 1000 + 60;
  } catch {
    return false;
  }
}

export function educationSessionUrl(entry: string, token: string): string {
  const url = `https://uis.nwpu.edu.cn/cas/login?service=${encodeURIComponent(entry)}`;
  return token ? url + '&idToken=' + encodeURIComponent(token) : url;
}
