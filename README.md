# Streaming SMB Network Drive Browser (Next.js)

A web-based SMB/CIFS file explorer with streaming file APIs and a lazy-loading folder UI.

## Features

- `GET /api/smb/list` directory listing
- `GET /api/smb/download` streamed file download
- `POST /api/smb/download-zip` streamed ZIP archive download
- `POST /api/smb/upload` multipart file upload
- `DELETE /api/smb/delete` file deletion
- `GET /api/smb/preview` inline image/text preview
- Secure path normalization and traversal protection
- Error mapping for authentication failure and missing paths
- Lazy tree loading with React Suspense and per-node loaders
- Directory cache to avoid redundant list calls after re-expand
- Breadcrumb navigation and file detail panel

## Requirements

- Node.js 20+
- Docker Desktop (for local Samba)

## Environment Variables

Copy `.env.example` to `.env.local` and update values as needed:

```ini
SMB_HOST=localhost
SMB_PORT=445
SMB_SHARE=share
SMB_USERNAME=user
SMB_PASSWORD=pass
SMB_DOMAIN=
```

## Start Samba Test Server

```bash
docker compose up -d samba
```

The compose setup creates:

- User: `user` (default)
- Share: `share`
- SMB ports: `139` and `445`

## Run App

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

## API Contracts

### 1. List Directory

- `GET /api/smb/list?path=/subfolder`

Response:

```json
[
	{
		"name": "example.txt",
		"type": "file",
		"size": 123,
		"lastModified": "2026-03-09T10:00:00.000Z"
	}
]
```

### 2. Download Single File

- `GET /api/smb/download?path=/folder/file.txt`

Headers include `Content-Type`, `Content-Disposition`, and `Content-Length` (when available).

### 3. Download ZIP

- `POST /api/smb/download-zip`

Request:

```json
{
	"paths": ["/a.txt", "/b.txt"]
}
```

Response headers include:

- `Content-Type: application/zip`
- `Content-Disposition: attachment; filename="archive.zip"`
- `Transfer-Encoding: chunked`

### 4. Upload

- `POST /api/smb/upload?path=/uploads`
- Body: `multipart/form-data` with field `file`

### 5. Delete

- `DELETE /api/smb/delete?path=/file_to_delete.txt`

### 6. Preview

- `GET /api/smb/preview?path=/test.png`
- Uses inline `Content-Disposition`

## Error Contracts

- Invalid credentials: `401` or `403`

```json
{
	"error": "Authentication failed. Please check your credentials."
}
```

- Missing path: `404`

```json
{
	"error": "Path not found."
}
```

## Frontend Test IDs

- `data-test-id="file-browser-container"`
- `data-test-id="tree-folder-node-<folder_name>"`
- `data-test-id="tree-loading-<folder_name>"`
- `data-test-id="tree-children-<folder_name>"`
- `data-test-id="breadcrumb-bar"`
- `data-test-id="breadcrumb-link-<segment_name>"`

## Validation Commands

```bash
npm run lint
npm run build
```

Then validate runtime endpoints against the Samba server.
