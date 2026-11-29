// Set GOOGLE_CLIENT_ID to enable Google Drive backup (see design.md, "Google setup").
export const GOOGLE_CLIENT_ID = '544111888626-vjtqn89o4acnb5spb7b4bl3ncv0g0m7n.apps.googleusercontent.com';
export const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
export const DRIVE_FOLDER_NAME = 'salah-tracker';
export const SYNC_INTERVAL_MS = 24 * 60 * 60 * 1000;
export const STALE_BACKUP_DAYS = 7;
// Developer tools (sample data). 'auto' = on for localhost only; true / false force it.
// A URL flag overrides this and is remembered by the browser: ?dev=1 turns it on, ?dev=0 turns it off.
export const DEV_TOOLS = 'auto';
export const FORMAT_VERSION = 2;
// Release number shown in Settings as "1.01_<fingerprint>". Bump on each release, only after the developer confirms (see AGENTS.md).
export const APP_VERSION = '1.01';
