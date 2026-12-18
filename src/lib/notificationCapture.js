import { Capacitor, registerPlugin } from "@capacitor/core";

const NotificationCapture = registerPlugin("NotificationCapture");

function isNative() {
  try { return Capacitor.isNativePlatform(); } catch { return false; }
}

export async function getNotificationCaptureStatus() {
  if (!isNative()) return { supported: false, enabled: false, captureEnabled: false };
  try {
    const res = await NotificationCapture.isEnabled();
    return { supported: true, enabled: !!res?.enabled, captureEnabled: !!res?.captureEnabled };
  } catch {
    return { supported: true, enabled: false, captureEnabled: false };
  }
}

export async function setNotificationCaptureEnabled(enabled) {
  if (!isNative()) return { supported: false, enabled: false, captureEnabled: false };
  const res = await NotificationCapture.setCaptureEnabled({ enabled: !!enabled });
  return { supported: true, enabled: !!res?.enabled, captureEnabled: !!res?.captureEnabled };
}

export async function openNotificationListenerSettings() {
  if (!isNative()) return false;
  await NotificationCapture.openSettings();
  return true;
}

export async function getPendingNotificationItems() {
  if (!isNative()) return [];
  try {
    const res = await NotificationCapture.getPending();
    return Array.isArray(res?.items) ? res.items : [];
  } catch {
    return [];
  }
}

export async function dismissNotificationItem(id) {
  if (!isNative()) return;
  try { await NotificationCapture.dismiss({ id: String(id || "") }); } catch {}
}

export async function clearPendingNotificationItems() {
  if (!isNative()) return;
  try { await NotificationCapture.clearPending(); } catch {}
}
