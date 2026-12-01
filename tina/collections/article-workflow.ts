import type { NativeSubmission } from '../validation';

const greekSounds = 'a v g d e z i th i k l m n x o p r s s t y f ch ps o'.split(' ');
const greek = Object.fromEntries([... 'αβγδεζηθικλμνξοπρσςτυφχψω'].map((letter, index) => [letter, greekSounds[index]]));

export function articleFilename({title}: Record<string, unknown>) {
  if (typeof title !== 'string' || !title.trim()) return '';
  const normalized = title.trim().toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
  const words = normalized.replace(/[α-ω]/g, letter => greek[letter] ?? letter)
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const fallback = [... normalized].slice(0, 10).map(character => character.codePointAt(0)!.toString(16)).join('-');
  const base = /^[a-z]/.test(words) ? words : 'article-' + (words || fallback);
  return base.slice(0, 80).replace(/-+$/, '');
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
}

function withPublicationDate<T extends Record<string, unknown>>(
  copy: T, now: string, previous?: Record<string, unknown>,
): T {
  const previousDate = previous?.status === 'published' && typeof previous.publishAt === 'string' ? previous.publishAt : '';
  return copy.status === 'published' && (copy.publishAt == null || copy.publishAt === '')
    ? {...copy, publishAt: previousDate || now}
    : copy;
}

export function prepareArticleSave<T extends Record<string, unknown>>(
  values: T, submission: NativeSubmission, now: string, previous?: Record<string, unknown>,
): T {
  const dated = withPublicationDate(values, now, previous);
  const originalTranslations = asRecord(values.translations);
  const previousTranslations = asRecord(previous?.translations);
  const translations = originalTranslations
    ? Object.fromEntries(Object.entries(originalTranslations).map(([locale, copy]) => {
        const translation = asRecord(copy);
        return [locale, translation ? withPublicationDate(translation, now, asRecord(previousTranslations?.[locale])) : copy];
      }))
    : values.translations;
  const localized = {...dated, ...(Object.hasOwn(values, 'translations') ? {translations} : {})};
  if (submission.operation === 'update') return localized;
  const filename = articleFilename(values);
  if (!filename || filename !== submission.filename) {
    throw Error('Enter an article title so Tina can generate the filename.');
  }
  return {...localized, contentId: filename, slug: filename, createdAt: now};
}
