# API Contract Validation Checklist

1. Start services: `docker compose up -d samba`.
2. Create test files in SMB share (using SMB client on host).
3. Run app: `npm run dev`.
4. Validate endpoints:
   - `GET /api/smb/list?path=/`
   - `GET /api/smb/download?path=/test.txt`
   - `POST /api/smb/download-zip`
   - `POST /api/smb/upload?path=/`
   - `DELETE /api/smb/delete?path=/file_to_delete.txt`
   - `GET /api/smb/preview?path=/test.png`
5. Validate error paths with invalid credentials and non-existent paths.
