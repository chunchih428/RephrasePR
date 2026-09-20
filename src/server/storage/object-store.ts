export interface StoredObject {
  key: string
  checksum: string
  byteLength: number
  mediaType: string
}

export interface PutObjectInput {
  repositoryScope: string
  body: Uint8Array
  mediaType: string
}

export interface ObjectStore {
  put(input: PutObjectInput): Promise<StoredObject>
  get(key: string): Promise<Uint8Array | null>
}
