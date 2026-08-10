import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

export type StoredDocument = {
  storageKey: string;
  contentType: string;
  checksum: string;
  bytes: Buffer;
  fileName: string;
  sizeBytes: number;
};

export type DocumentStorage = {
  save(input: {
    tenantId: string;
    storageKey: string;
    fileName: string;
    contentType: string;
    body: Buffer | string;
  }): Promise<StoredDocument>;
  read(storageKey: string): Promise<Buffer>;
};

export function sha256Hex(bytes: Buffer): string {
  return createHash('sha256').update(bytes).digest('hex');
}

function sanitizeFileName(fileName: string): string {
  return fileName.replace(/[^\w.-]+/g, '_');
}

export class LocalDevelopmentStorage implements DocumentStorage {
  constructor(private readonly rootDir: string) {}

  async save(input: {
    tenantId: string;
    storageKey: string;
    fileName: string;
    contentType: string;
    body: Buffer | string;
  }): Promise<StoredDocument> {
    // Prevent path traversal outside root
    const normalized = path.normalize(input.storageKey).replace(/^([/\\])+/, '');
    if (normalized.includes('..')) {
      throw new Error('INVALID_STORAGE_KEY');
    }
    const bytes = Buffer.isBuffer(input.body) ? input.body : Buffer.from(input.body, 'utf8');
    const fullPath = path.join(this.rootDir, normalized);
    const rootResolved = path.resolve(this.rootDir);
    if (!path.resolve(fullPath).startsWith(rootResolved)) {
      throw new Error('INVALID_STORAGE_KEY');
    }
    await mkdir(path.dirname(fullPath), { recursive: true });
    await writeFile(fullPath, bytes);
    return {
      storageKey: normalized,
      contentType: input.contentType,
      checksum: sha256Hex(bytes),
      bytes,
      fileName: sanitizeFileName(input.fileName),
      sizeBytes: bytes.byteLength,
    };
  }

  async read(storageKey: string): Promise<Buffer> {
    const normalized = path.normalize(storageKey).replace(/^([/\\])+/, '');
    if (normalized.includes('..')) throw new Error('INVALID_STORAGE_KEY');
    return readFile(path.join(this.rootDir, normalized));
  }
}

/**
 * S3-compatible storage (AWS S3 / MinIO).
 * Requires DOCUMENT_STORAGE_PROVIDER=s3 and S3_* env vars.
 */
export class S3Storage implements DocumentStorage {
  // Dynamic AWS SDK client; typed loosely to avoid eslint import() annotation issues.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private client: any = null;

  constructor(
    private readonly config: {
      bucket: string;
      region: string;
      endpoint?: string;
      accessKeyId: string;
      secretAccessKey: string;
      forcePathStyle?: boolean;
    },
  ) {}

  private async getClient() {
    if (this.client) return this.client;
    const { S3Client } = await import('@aws-sdk/client-s3');
    this.client = new S3Client({
      region: this.config.region,
      endpoint: this.config.endpoint,
      forcePathStyle: this.config.forcePathStyle ?? Boolean(this.config.endpoint),
      credentials: {
        accessKeyId: this.config.accessKeyId,
        secretAccessKey: this.config.secretAccessKey,
      },
    });
    return this.client;
  }

  async save(input: {
    tenantId: string;
    storageKey: string;
    fileName: string;
    contentType: string;
    body: Buffer | string;
  }): Promise<StoredDocument> {
    const { PutObjectCommand } = await import('@aws-sdk/client-s3');
    const bytes = Buffer.isBuffer(input.body) ? input.body : Buffer.from(input.body, 'utf8');
    const key = input.storageKey.replace(/^([/\\])+/, '');
    if (key.includes('..')) throw new Error('INVALID_STORAGE_KEY');
    const client = await this.getClient();
    await client.send(
      new PutObjectCommand({
        Bucket: this.config.bucket,
        Key: key,
        Body: bytes,
        ContentType: input.contentType,
        // Never public
        ACL: undefined,
      }),
    );
    return {
      storageKey: key,
      contentType: input.contentType,
      checksum: sha256Hex(bytes),
      bytes,
      fileName: sanitizeFileName(input.fileName),
      sizeBytes: bytes.byteLength,
    };
  }

  async read(storageKey: string): Promise<Buffer> {
    const { GetObjectCommand } = await import('@aws-sdk/client-s3');
    const key = storageKey.replace(/^([/\\])+/, '');
    if (key.includes('..')) throw new Error('INVALID_STORAGE_KEY');
    const client = await this.getClient();
    const res = await client.send(new GetObjectCommand({ Bucket: this.config.bucket, Key: key }));
    const stream = res.Body;
    if (!stream) throw new Error('S3_OBJECT_EMPTY');
    const chunks: Buffer[] = [];
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    for await (const chunk of stream as any) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    return Buffer.concat(chunks);
  }
}

export function createDocumentStorageFromEnv(env: NodeJS.ProcessEnv = process.env): DocumentStorage {
  const provider = (env.DOCUMENT_STORAGE_PROVIDER ?? 'local').toLowerCase();
  if (provider === 's3') {
    const bucket = env.S3_BUCKET;
    const region = env.S3_REGION ?? 'us-east-1';
    const accessKeyId = env.S3_ACCESS_KEY;
    const secretAccessKey = env.S3_SECRET_KEY;
    if (!bucket || !accessKeyId || !secretAccessKey) {
      throw new Error('S3 storage requires S3_BUCKET, S3_ACCESS_KEY, S3_SECRET_KEY');
    }
    return new S3Storage({
      bucket,
      region,
      endpoint: env.S3_ENDPOINT,
      accessKeyId,
      secretAccessKey,
      forcePathStyle: env.S3_FORCE_PATH_STYLE === 'true',
    });
  }
  const rootRaw =
    env.DOCUMENT_STORAGE_ROOT ?? path.resolve(process.cwd(), '../../.local/document-storage');
  const root = path.isAbsolute(rootRaw) ? rootRaw : path.resolve(process.cwd(), rootRaw);
  return new LocalDevelopmentStorage(root);
}
