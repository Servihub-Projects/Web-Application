import { createHash, createHmac } from 'crypto';

/** Private files are only served through /api/files, after an access check. */
export type Visibility = 'public' | 'private';

/** Files live in Cloudflare R2. Its S3-compatible API needs only these signed requests, so no SDK is used. */
function getConfig(visibility: Visibility) {
  const { R2_ENDPOINT, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_PRIVATE_BUCKET } = process.env;
  const R2_BUCKET = visibility === 'private' ? R2_PRIVATE_BUCKET : process.env.R2_BUCKET;
  if (visibility === 'private' && R2_PRIVATE_BUCKET === process.env.R2_BUCKET) {
    throw new Error('R2_PRIVATE_BUCKET must be set to a different bucket from the public R2_BUCKET.');
  }
  if (!R2_ENDPOINT || !R2_BUCKET || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY) {
    throw new Error('File storage is not configured. Set the R2_* environment variables.');
  }
  return {
    endpoint: R2_ENDPOINT.replace(/\/$/, ''),
    bucket: R2_BUCKET,
    accessKeyId: R2_ACCESS_KEY_ID,
    secretAccessKey: R2_SECRET_ACCESS_KEY,
  };
}

const sha256 = (data: string | Uint8Array) => createHash('sha256').update(data).digest('hex');
const hmac = (key: string | Buffer, data: string) => createHmac('sha256', key).update(data).digest();

// AWS Signature Version 4: https://docs.aws.amazon.com/AmazonS3/latest/API/sig-v4-header-based-auth.html
async function sendSigned(
  method: 'GET' | 'PUT' | 'DELETE',
  key: string,
  visibility: Visibility,
  body: Uint8Array<ArrayBuffer> = new Uint8Array(),
  extraHeaders: Record<string, string> = {}
): Promise<Response> {
  const { endpoint, bucket, accessKeyId, secretAccessKey } = getConfig(visibility);
  const url = new URL(`${endpoint}/${bucket}/${key}`);
  const timestamp = new Date().toISOString().replace(/[-:]|\.\d{3}/g, '');
  const date = timestamp.slice(0, 8);
  const scope = `${date}/auto/s3/aws4_request`;

  const headers: Record<string, string> = {
    ...extraHeaders,
    host: url.host,
    'x-amz-content-sha256': sha256(body),
    'x-amz-date': timestamp,
  };
  const names = Object.keys(headers).sort();
  const signedHeaders = names.join(';');
  const canonicalRequest = [
    method,
    url.pathname,
    '',
    ...names.map((name) => `${name}:${headers[name]}`),
    '',
    signedHeaders,
    headers['x-amz-content-sha256'],
  ].join('\n');

  const signingKey = [date, 'auto', 's3', 'aws4_request'].reduce<string | Buffer>(hmac, `AWS4${secretAccessKey}`);
  const signature = hmac(
    signingKey as Buffer,
    ['AWS4-HMAC-SHA256', timestamp, scope, sha256(canonicalRequest)].join('\n')
  ).toString('hex');

  return fetch(url, {
    method,
    body: method === 'PUT' ? body : undefined,
    headers: {
      ...headers,
      authorization: `AWS4-HMAC-SHA256 Credential=${accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
    },
    signal: AbortSignal.timeout(20_000),
  });
}

export async function putObject(
  key: string,
  body: Uint8Array<ArrayBuffer>,
  contentType: string,
  visibility: Visibility
): Promise<void> {
  const response = await sendSigned('PUT', key, visibility, body, {
    'cache-control': visibility === 'private' ? 'private, no-store' : 'public, max-age=31536000, immutable',
    'content-type': contentType,
  });
  if (!response.ok) throw new Error(`File upload failed with status ${response.status}.`);
}

export async function getPrivateObject(key: string): Promise<ArrayBuffer> {
  const response = await sendSigned('GET', key, 'private');
  if (!response.ok) throw new Error(`File download failed with status ${response.status}.`);
  return response.arrayBuffer();
}

export async function deleteObject(key: string, visibility: Visibility): Promise<void> {
  const response = await sendSigned('DELETE', key, visibility);
  if (!response.ok && response.status !== 404) {
    throw new Error(`File deletion failed with status ${response.status}.`);
  }
}

/** The database stores keys, not addresses, so the public domain can change without a data migration. */
export function fileUrl(key: string | null): string | undefined {
  const base = process.env.R2_PUBLIC_URL;
  return key && base ? `${base.replace(/\/$/, '')}/${key}` : undefined;
}
