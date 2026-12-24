import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { Language } from '../types/canasta';
import { OperationType, db, handleFirestoreError } from '../firebase';
import { ensureMultiplayerAuth } from './multiplayer';

export const ADMIN_FEEDBACK_EMAIL = 'jginteractivegaming@gmail.com';
const ADMIN_INBOX_EMAILS = new Set<string>([
  'jginteractivegaming@gmail.com',
  'gtherreault@hotmail.com',
]);

export type FeedbackCategory = 'suggestion' | 'bug' | 'compliment' | 'question';
export type FeedbackStatus = 'new' | 'read';

export interface PlayerFeedbackInput {
  name: string;
  email: string;
  country: string;
  category: FeedbackCategory;
  message: string;
  appLang: Language;
}

export interface PlayerFeedbackRecord {
  feedbackId: string;
  authorUid: string;
  name: string;
  email: string;
  country: string;
  category: FeedbackCategory;
  message: string;
  status: FeedbackStatus;
  appLang: Language;
  createdAtMs: number;
}

export const POPULAR_COUNTRIES: readonly string[] = [
  'Canada',
  'United States',
  'France',
  'United Kingdom',
  'Belgium',
  'Switzerland',
  'Australia',
  'Germany',
  'Spain',
  'Italy',
  'Mexico',
  'Brazil',
  'Other',
];

const SIMPLE_EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isAdminFeedbackEmail(email: string | null | undefined, emailVerified?: boolean): boolean {
  if (!email || emailVerified === false) return false;
  return ADMIN_INBOX_EMAILS.has(email.trim().toLowerCase());
}

export function validateFeedbackInput(
  input: PlayerFeedbackInput
): { ok: true; sanitized: PlayerFeedbackInput } | { ok: false; errorCode: string } {
  const name = input.name.trim().slice(0, 60);
  const email = input.email.trim().slice(0, 120);
  const country = input.country.trim().slice(0, 64);
  const message = input.message.trim().slice(0, 1500);
  const category: FeedbackCategory =
    input.category === 'bug' ||
    input.category === 'compliment' ||
    input.category === 'question'
      ? input.category
      : 'suggestion';

  if (name.length < 1) {
    return { ok: false, errorCode: 'name_required' };
  }
  if (email.length > 0 && !SIMPLE_EMAIL_REGEX.test(email)) {
    return { ok: false, errorCode: 'invalid_email' };
  }
  if (country.length < 1) {
    return { ok: false, errorCode: 'country_required' };
  }
  if (message.length < 5) {
    return { ok: false, errorCode: 'message_too_short' };
  }

  return {
    ok: true,
    sanitized: {
      name,
      email,
      country,
      category,
      message,
      appLang: input.appLang,
    },
  };
}

export function generateFeedbackDocId(): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `fb_${Date.now()}_${rand}`;
}

export function buildFeedbackMailtoHref(input: Partial<PlayerFeedbackInput>, lang: Language): string {
  const fr = lang === 'fr';
  const categoryLabels: Record<FeedbackCategory, string> = fr
    ? {
        suggestion: 'Suggestion',
        bug: 'Problème / Bug',
        compliment: 'Commentaire positif',
        question: 'Question',
      }
    : {
        suggestion: 'Suggestion',
        bug: 'Bug Report',
        compliment: 'Compliment',
        question: 'Question',
      };
  const cat = input.category && categoryLabels[input.category] ? categoryLabels[input.category] : 'Feedback';
  const subject = `Canasta Hand & Foot — ${cat}`;
  const lines = [
    `${fr ? 'Nom' : 'Name'}: ${(input.name ?? '').trim()}`,
    `${fr ? 'Courriel' : 'Email'}: ${(input.email ?? '').trim()}`,
    `${fr ? 'Pays' : 'Country'}: ${(input.country ?? '').trim()}`,
    '',
    (input.message ?? '').trim(),
  ];
  return `mailto:${ADMIN_FEEDBACK_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(lines.join('\n'))}`;
}

export async function submitPlayerFeedback(input: PlayerFeedbackInput): Promise<string> {
  const check = validateFeedbackInput(input);
  if (!check.ok) {
    throw new Error(check.errorCode);
  }
  const uid = await ensureMultiplayerAuth();
  const feedbackId = generateFeedbackDocId();
  const path = `feedback/${feedbackId}`;
  const ref = doc(db, 'feedback', feedbackId);

  try {
    await setDoc(ref, {
      feedbackId,
      authorUid: uid,
      name: check.sanitized.name,
      email: check.sanitized.email,
      country: check.sanitized.country,
      category: check.sanitized.category,
      message: check.sanitized.message,
      status: 'new',
      appLang: check.sanitized.appLang,
      createdAt: serverTimestamp(),
    });
    return feedbackId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function listPlayerFeedbackAdmin(maxItems = 100): Promise<PlayerFeedbackRecord[]> {
  const path = 'feedback';
  try {
    const q = query(
      collection(db, 'feedback'),
      orderBy('createdAt', 'desc'),
      limit(Math.max(1, Math.min(200, maxItems)))
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      const createdAt = data.createdAt;
      const createdAtMs =
        createdAt instanceof Timestamp
          ? createdAt.toMillis()
          : typeof createdAt?.toMillis === 'function'
            ? createdAt.toMillis()
            : Date.now();
      return {
        feedbackId: typeof data.feedbackId === 'string' ? data.feedbackId : d.id,
        authorUid: typeof data.authorUid === 'string' ? data.authorUid : '',
        name: typeof data.name === 'string' ? data.name : '',
        email: typeof data.email === 'string' ? data.email : '',
        country: typeof data.country === 'string' ? data.country : '',
        category:
          data.category === 'bug' ||
          data.category === 'compliment' ||
          data.category === 'question'
            ? data.category
            : 'suggestion',
        message: typeof data.message === 'string' ? data.message : '',
        status: data.status === 'read' ? 'read' : 'new',
        appLang:
          data.appLang === 'fr' ||
          data.appLang === 'es' ||
          data.appLang === 'de' ||
          data.appLang === 'it'
            ? data.appLang
            : 'en',
        createdAtMs,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function setFeedbackStatusAdmin(
  feedbackId: string,
  status: FeedbackStatus
): Promise<void> {
  const path = `feedback/${feedbackId}`;
  try {
    await updateDoc(doc(db, 'feedback', feedbackId), { status });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteFeedbackAdmin(feedbackId: string): Promise<void> {
  const path = `feedback/${feedbackId}`;
  try {
    await deleteDoc(doc(db, 'feedback', feedbackId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
