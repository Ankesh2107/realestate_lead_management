import { waitUntil } from '@vercel/functions';
import logger from '../utils/logger';
import { createDebouncer } from '../utils/debounce';
import { handleTurn } from './conversationService';

export interface HandleIncomingParams {
  channel: string;
  externalUserId: string;
  text: string;
  messageId?: string;
  name?: string | null;
  phone?: string | null;
  language?: string | null;
}

type Meta = Omit<HandleIncomingParams, 'text' | 'messageId'> & { onReply: (reply: string) => Promise<void> };

const add = createDebouncer<Meta>(parseInt(process.env.DEBOUNCE_MS || '6000', 10), async (texts, { onReply, ...who }) => {
  try {
    const { reply, skipped } = await handleTurn({ ...who, text: texts.join('\n') });
    if (!skipped && reply) await onReply(reply);
  } catch (err: any) {
    logger.error('[debounce] turn failed', err);
  }
});

/** The webhook answers at once. waitUntil keeps the function running until the reply is sent. */
export function handleIncoming({ text, messageId, ...who }: HandleIncomingParams, onReply: (reply: string) => Promise<void>) {
  waitUntil(add(`${who.channel}:${who.externalUserId}`, text, { ...who, onReply }, messageId));
}
