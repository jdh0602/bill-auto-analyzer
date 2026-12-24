import * as CFB from 'cfb';
import { cbc, ecb } from '@noble/ciphers/aes.js';
import { sha1 } from '@noble/hashes/legacy.js';
import { sha256, sha384, sha512 } from '@noble/hashes/sha2.js';

/**
 * 비밀번호가 걸린 .xlsx를 브라우저 안에서 푼다 (MS-OFFCRYPTO Agile / Standard 방식).
 * 파일과 비밀번호는 서버로 보내지 않는다.
 */

export class WrongPasswordError extends Error {
  constructor() {
    super('비밀번호가 맞지 않습니다.');
    this.name = 'WrongPasswordError'; // 지연 로딩되는 모듈이라 이름으로 구분한다
  }
}

type Hash = (data: Uint8Array) => Uint8Array;
const HASHES: Record<string, Hash> = { SHA1: sha1, 'SHA-1': sha1, SHA256: sha256, SHA384: sha384, SHA512: sha512 };

const CFB_MAGIC = [0xd0, 0xcf, 0x11, 0xe0];
export function isOleContainer(file: Uint8Array): boolean {
  return CFB_MAGIC.every((b, i) => file[i] === b);
}

const fromBase64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const equal = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((x, i) => x === b[i]);

function concat(...parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let offset = 0;
  for (const p of parts) {
    out.set(p, offset);
    offset += p.length;
  }
  return out;
}

function uint32(n: number): Uint8Array {
  const out = new Uint8Array(4);
  new DataView(out.buffer).setUint32(0, n, true);
  return out;
}

function utf16(s: string): Uint8Array {
  const out = new Uint8Array(s.length * 2);
  for (let i = 0; i < s.length; i++) {
    out[i * 2] = s.charCodeAt(i) & 0xff;
    out[i * 2 + 1] = s.charCodeAt(i) >> 8;
  }
  return out;
}

/** 길이를 맞춘다: 길면 자르고 짧으면 0x36으로 채운다 */
function fit(data: Uint8Array, size: number): Uint8Array {
  const out = new Uint8Array(size).fill(0x36);
  out.set(data.subarray(0, size));
  return out;
}

function stretchPassword(hash: Hash, salt: Uint8Array, password: string, spins: number): Uint8Array {
  let h = hash(concat(salt, utf16(password)));
  const buf = new Uint8Array(4 + h.length);
  const view = new DataView(buf.buffer);
  for (let i = 0; i < spins; i++) {
    view.setUint32(0, i, true);
    buf.set(h, 4);
    h = hash(buf);
  }
  return h;
}

function readSize(pkg: Uint8Array): number {
  return Number(new DataView(pkg.buffer, pkg.byteOffset, 8).getBigUint64(0, true));
}

const BLOCK = {
  verifierInput: Uint8Array.of(0xfe, 0xa7, 0xd2, 0x76, 0x3b, 0x4b, 0x9e, 0x79),
  verifierValue: Uint8Array.of(0xd7, 0xaa, 0x0f, 0x6d, 0x30, 0x61, 0x34, 0x4e),
  key: Uint8Array.of(0x14, 0x6e, 0x0b, 0xe7, 0xab, 0xac, 0xd0, 0xd6),
};

function decryptAgile(info: Uint8Array, pkg: Uint8Array, password: string): Uint8Array {
  const xml = new DOMParser().parseFromString(new TextDecoder().decode(info.subarray(8)), 'application/xml');
  const keyData = xml.getElementsByTagNameNS('*', 'keyData')[0];
  const encKey = xml.getElementsByTagNameNS('*', 'encryptedKey')[0];
  if (!keyData || !encKey) throw new Error('지원하지 않는 암호화 방식입니다.');

  const attr = (el: Element, name: string) => el.getAttribute(name) ?? '';
  const hashOf = (el: Element) => {
    const hash = HASHES[attr(el, 'hashAlgorithm')];
    if (!hash || attr(el, 'cipherAlgorithm') !== 'AES' || attr(el, 'cipherChaining') !== 'ChainingModeCBC') {
      throw new Error('지원하지 않는 암호화 방식입니다.');
    }
    return hash;
  };

  const pwHash = hashOf(encKey);
  const salt = fromBase64(attr(encKey, 'saltValue'));
  const keyBytes = Number(attr(encKey, 'keyBits')) / 8;
  const stretched = stretchPassword(pwHash, salt, password, Number(attr(encKey, 'spinCount')));
  const iv = fit(salt, Number(attr(encKey, 'blockSize')));
  const open = (block: Uint8Array, name: string) =>
    cbc(fit(pwHash(concat(stretched, block)), keyBytes), iv, { disablePadding: true }).decrypt(fromBase64(attr(encKey, name)));

  const input = open(BLOCK.verifierInput, 'encryptedVerifierHashInput').subarray(0, salt.length);
  const expected = open(BLOCK.verifierValue, 'encryptedVerifierHashValue').subarray(0, Number(attr(encKey, 'hashSize')));
  if (!equal(pwHash(input), expected)) throw new WrongPasswordError();

  const fileKey = open(BLOCK.key, 'encryptedKeyValue').subarray(0, Number(attr(keyData, 'keyBits')) / 8);
  const dataHash = hashOf(keyData);
  const dataSalt = fromBase64(attr(keyData, 'saltValue'));
  const blockSize = Number(attr(keyData, 'blockSize'));

  const body = pkg.subarray(8);
  const chunks: Uint8Array[] = [];
  for (let i = 0; i * 4096 < body.length; i++) {
    const chunk = body.subarray(i * 4096, (i + 1) * 4096);
    const usable = chunk.subarray(0, chunk.length - (chunk.length % 16));
    chunks.push(cbc(fileKey, fit(dataHash(concat(dataSalt, uint32(i))), blockSize), { disablePadding: true }).decrypt(usable));
  }
  return concat(...chunks).slice(0, readSize(pkg));
}

function decryptStandard(info: Uint8Array, pkg: Uint8Array, password: string): Uint8Array {
  const view = new DataView(info.buffer, info.byteOffset, info.byteLength);
  const headerSize = view.getUint32(8, true);
  const algorithm = view.getUint32(12 + 8, true);
  const keyBytes = view.getUint32(12 + 16, true) / 8;
  if (![0x660e, 0x660f, 0x6610].includes(algorithm)) throw new Error('지원하지 않는 암호화 방식입니다.');

  const v = 12 + headerSize;
  const salt = info.slice(v + 4, v + 20);
  const verifier = info.slice(v + 20, v + 36);
  const verifierHash = info.slice(v + 40, v + 72);

  const final = sha1(concat(stretchPassword(sha1, salt, password, 50000), uint32(0)));
  const derive = (pad: number) => {
    const buf = new Uint8Array(64).fill(pad);
    final.forEach((b, i) => (buf[i] ^= b));
    return sha1(buf);
  };
  const key = concat(derive(0x36), derive(0x5c)).slice(0, keyBytes);
  const open = (data: Uint8Array) => ecb(key, { disablePadding: true }).decrypt(data);
  if (!equal(sha1(open(verifier)), open(verifierHash).subarray(0, 20))) throw new WrongPasswordError();

  const body = pkg.slice(8);
  return open(body.slice(0, body.length - (body.length % 16))).slice(0, readSize(pkg));
}

export function decryptXlsx(file: Uint8Array, password: string): Uint8Array {
  const container = CFB.read(file, { type: 'array' });
  const stream = (name: string) => {
    const content = CFB.find(container, name)?.content;
    return content ? Uint8Array.from(content as ArrayLike<number>) : null;
  };
  const info = stream('EncryptionInfo');
  const pkg = stream('EncryptedPackage');
  if (!info || !pkg) throw new Error('옛 .xls 형식은 읽을 수 없습니다. .xlsx로 저장해 주세요.');

  const major = info[0] | (info[1] << 8);
  const minor = info[2] | (info[3] << 8);
  if (major === 4 && minor === 4) return decryptAgile(info, pkg, password);
  if (minor === 2) return decryptStandard(info, pkg, password);
  throw new Error('지원하지 않는 암호화 방식입니다.');
}
