import { isOleContainer } from './xlsxDecrypt';

export class PasswordRequiredError extends Error {}

/** .xlsx 첫 시트를 행 배열로 읽는다. 암호가 걸려 있으면 비밀번호가 필요하다. */
export async function readXlsxRows(file: File, password?: string): Promise<unknown[][]> {
  let bytes: Uint8Array = new Uint8Array(await file.arrayBuffer());
  if (isOleContainer(bytes)) {
    if (!password) throw new PasswordRequiredError('비밀번호가 필요합니다.');
    const { decryptXlsx } = await import('./xlsxDecrypt');
    bytes = decryptXlsx(bytes, password);
  }
  const { readSheet } = await import('read-excel-file/browser');
  return readSheet(new Blob([bytes as BlobPart]));
}
