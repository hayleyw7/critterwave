export const STORAGE_KEY = "critterwave-v1.1";
export const LEGACY_CAMPAIGN_BACKUP_KEY = "critterwave-legacy-100-backup";
/** Older localStorage keys migrated to STORAGE_KEY on first read. */
export const LEGACY_STORAGE_KEYS = [
  "critterwave-v1.0",
  "critterwave-v0.7",
  "critterwave-v6",
] as const;

export const INTRO_SEEN_KEY = "critterwave-intro-seen";
