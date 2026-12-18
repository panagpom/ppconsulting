import type {CompositionDraft} from '../packages/content/composition.mjs';
import type {Target} from './fields/home-preview';

type Path = readonly (string | number)[];
type Issue = {path:Path; code?:string; message?:string; minimum?:number; maximum?:number};

export class HomeSaveIssue extends Error {
  constructor(message: string, readonly path: Path, cause?: unknown) {
    super(message,{cause});
    this.name = 'HomeSaveIssue';
  }
}

export type HomeIssueLocation = {target:Target} | {name:string};

function atIndexOrId(entries: readonly {id:string}[] | undefined, part: string | number | undefined) {
  if (part === undefined) return;
  return /^\d+$/.test(String(part)) ? entries?.[Number(part)] : entries?.find(item => item.id === part);
}

export function homeIssueLocation(path: Path, draft: CompositionDraft): HomeIssueLocation | undefined {
  const [kind, group, id, ...rest] = path;
  if (kind === 'meta' && ['title','seoDescription','noindex'].includes(String(group)))
    return {name:`meta.${group}`};
  if (kind === 'status' || kind === 'publishAt') return {name:kind};
  if (kind === 'copy' && group === 'sections') {
    const copy = atIndexOrId(draft.copy?.sections,id) as CompositionDraft['copy']['sections'][number] | undefined;
    if (!copy) return;
    const fields = rest.map(String);
    if (fields[0] === 'items' && /^\d+$/.test(fields[1]))
      fields[1] = (copy.items as {id:string}[] | undefined)?.[Number(fields[1])]?.id ?? fields[1];
    if (fields[0] === 'orbit' && /^\d+$/.test(fields[1]))
      fields[1] = (copy.orbit as {icon:string}[] | undefined)?.[Number(fields[1])]?.icon ?? fields[1];
    if (fields[0] === 'image' && fields.length === 1) fields.push('alt');
    return {target:{sectionId:copy.id,scope:'copy',path:fields.join('.'),label:''}};
  }
  if (kind === 'sections') {
    const section = atIndexOrId(draft.sections,group) as CompositionDraft['sections'][number] | undefined;
    if (!section) return;
    if (id === 'media') return {target:{sectionId:section.id,scope:'media',path:'src',label:''}};
    if (id === 'items' && rest[1] === 'media') {
      const item = atIndexOrId(section.items,rest[0]);
      if (item) return {target:{sectionId:section.id,scope:'media',path:`items.${item.id}.src`,label:''}};
    }
    return {target:{
      sectionId:section.id,scope:id === 'items' ? 'copy' : 'appearance',
      path:id === 'appearance' ? rest.join('.') : String(id ?? ''),label:'',
    }};
  }
}

function messageFor(issue: Issue) {
  const field = issue.path.at(-1);
  if (field === 'href') return 'Βάλε έναν έγκυρο σύνδεσμο.';
  if (field === 'alt') return 'Πρόσθεσε μια σύντομη περιγραφή της εικόνας.';
  if (field === 'backgroundColor') return 'Χρησιμοποίησε κωδικό χρώματος με έξι ψηφία, π.χ. #087386.';
  if (field === 'src' || field === 'backgroundImage' || field === 'secondaryImage') return 'Διάλεξε μια εικόνα από τη βιβλιοθήκη.';
  if (field === 'publishAt') return 'Διάλεξε έγκυρη ημερομηνία δημοσίευσης.';
  if (field === 'items' && issue.message?.includes('require items')) return 'Πρόσθεσε τουλάχιστον ένα στοιχείο ή κρύψε την ενότητα.';
  if (issue.code === 'too_small' && issue.minimum === 1) return 'Συμπλήρωσε αυτό το πεδίο.';
  if (issue.code === 'too_big' && typeof issue.maximum === 'number') return `Μείωσε το περιεχόμενο. Μέγιστο επιτρεπόμενο όριο ${issue.maximum}.`;
  if (['imageOpacity','imageOpacityMobile','overlayOpacity'].includes(String(field))) return 'Βάλε τιμή από 0 έως 1.';
  if (issue.code === 'invalid_type' && issue.message?.includes('undefined')) return 'Συμπλήρωσε αυτό το πεδίο.';
  return 'Έλεγξε την τιμή σε αυτό το πεδίο.';
}

export function withHomeValidation<T>(values: unknown, validate: () => T): T {
  try {
    return validate();
  } catch (error) {
    if (error instanceof HomeSaveIssue) throw error;
    const issues = (error as {issues?: Issue[]} | null)?.issues;
    const issue = Array.isArray(issues) && issues.find(entry => homeIssueLocation(entry.path,values as CompositionDraft));
    if (issue) throw new HomeSaveIssue(messageFor(issue),issue.path,error);
    throw error;
  }
}
