import { Capacitor, registerPlugin } from '@capacitor/core';

const NotificationCapture = registerPlugin<{
  isEnabled(): Promise<{ enabled: boolean; captureEnabled: boolean }>;
  setCaptureEnabled(
    options: { enabled: boolean }
  ): Promise<{ enabled: boolean; captureEnabled: boolean }>;
  openSettings(): Promise<void>;
  getPending(): Promise<{ items: PendingNotificationItem[] }>;
  dismiss(options: { id: string }): Promise<void>;
  clearPending(): Promise<void>;
}>('NotificationCapture');

export interface PendingNotificationItem {
  id: string;
  packageName: string;
  title: string;
  text: string;
  postedAt: number;
}

export interface NotificationCaptureStatus {
  supported: boolean;
  enabled: boolean;
  captureEnabled: boolean;
}

function isNative(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export async function getNotificationCaptureStatus(): Promise<NotificationCaptureStatus> {
  if (!isNative()) return { supported: false, enabled: false, captureEnabled: false };
  try {
    const res = await NotificationCapture.isEnabled();
    return {
      supported: true,
      enabled: Boolean(res?.enabled),
      captureEnabled: Boolean(res?.captureEnabled),
    };
  } catch {
    return { supported: true, enabled: false, captureEnabled: false };
  }
}

export async function setNotificationCaptureEnabled(
  enabled: boolean
): Promise<NotificationCaptureStatus> {
  if (!isNative()) return { supported: false, enabled: false, captureEnabled: false };
  try {
    const res = await NotificationCapture.setCaptureEnabled({ enabled: Boolean(enabled) });
    return {
      supported: true,
      enabled: Boolean(res?.enabled),
      captureEnabled: Boolean(res?.captureEnabled),
    };
  } catch {
    return { supported: true, enabled: false, captureEnabled: false };
  }
}

export async function openNotificationListenerSettings(): Promise<boolean> {
  if (!isNative()) return false;
  try {
    await NotificationCapture.openSettings();
    return true;
  } catch {
    return false;
  }
}

export async function getPendingNotificationItems(): Promise<PendingNotificationItem[]> {
  if (!isNative()) return [];
  try {
    const res = await NotificationCapture.getPending();
    return Array.isArray(res?.items) ? res.items : [];
  } catch {
    return [];
  }
}

export async function dismissNotificationItem(id: string): Promise<void> {
  if (!isNative()) return;
  try {
    await NotificationCapture.dismiss({ id: String(id || '') });
  } catch {}
}

export async function clearPendingNotificationItems(): Promise<void> {
  if (!isNative()) return;
  try {
    await NotificationCapture.clearPending();
  } catch {}
}
