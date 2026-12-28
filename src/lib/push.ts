import webpush from 'web-push';
import { createServiceClient } from '@/lib/supabase/server';

const publicVapidKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
const privateVapidKey = process.env.VAPID_PRIVATE_KEY;

if (publicVapidKey && privateVapidKey) {
  webpush.setVapidDetails(
    'mailto:admin@arabianparfums.com.ar',
    publicVapidKey,
    privateVapidKey
  );
}

export interface PushNotificationPayload {
  title: string;
  body: string;
  url?: string;
}

export async function sendPushToAllSubscribers(payload: PushNotificationPayload) {
  if (!publicVapidKey || !privateVapidKey) {
    console.warn('VAPID keys not configured; skipping push notifications.');
    return;
  }

  const supabase = createServiceClient();
  const { data: subscriptions, error } = await supabase
    .from('push_subscriptions')
    .select('id, endpoint, p256dh, auth');

  if (error) {
    console.error('Could not load push subscriptions:', error.code || 'unknown error');
    return;
  }
  if (!subscriptions || subscriptions.length === 0) {
    console.info('No push subscriptions are registered for order notifications.');
    return;
  }

  const bodyString = JSON.stringify(payload);

  await Promise.allSettled(
    subscriptions.map(async (sub) => {
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: {
              p256dh: sub.p256dh,
              auth: sub.auth,
            },
          },
          bodyString
        );
      } catch (err: unknown) {
        const statusCode = (err as { statusCode?: number })?.statusCode;
        if (statusCode === 404 || statusCode === 410) {
          const { error: deleteError } = await supabase.from('push_subscriptions').delete().eq('id', sub.id);
          if (deleteError) {
            console.error('Could not remove expired push subscription:', deleteError.code || 'unknown error');
          }
        } else {
          console.error(`Push delivery failed (HTTP ${statusCode || 'unknown'}).`);
        }
      }
    })
  );
}

