/**
 * Popup text shown after a report is saved.
 * `upload` is null when no upload was attempted because the phone is offline.
 */
export function reportSavedAlert(
  incidentIdNum: number,
  upload: { ok: boolean; message: string } | null,
): { title: string; message: string } {
  if (upload?.ok) {
    return {
      title: 'Report Sent',
      message: `ID #${incidentIdNum} was sent to the Cloud Relay.`,
    };
  }
  const reason = upload ? `\n\nUpload failed: ${upload.message}` : '';
  return {
    title: 'Report Saved Offline',
    message: `ID #${incidentIdNum} stored locally and queued for Cloud / BLE relay.${reason}`,
  };
}
