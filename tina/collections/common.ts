import type { Collection, TinaField } from 'tinacms';
import type { ProjectConfig } from '../../packages/config/project.mjs';
import { validateCurrentSave, resolveNativeSubmission } from '../validation';
import { HomeSaveIssue } from '../home-validation';

const collectionLabels: Record<string, {en:string; el:string}> = {
  page:{en:'Pages',el:'Σελίδες'}, offering:{en:'Offerings',el:'Υπηρεσίες'}, person:{en:'People',el:'Ομάδα'},
  article:{en:'Articles',el:'Άρθρα'}, campaign:{en:'Campaigns',el:'Καμπάνιες'}, settings:{en:'Settings',el:'Ρυθμίσεις'},
};

export function collection(
  name: string,
  path: string,
  fields: TinaField[],
  project: ProjectConfig,
  protectedRecords = false,
): Collection {
  return {
    name,
    label: collectionLabels[name]?.[project.locale === 'el' ? 'el' : 'en'] ?? name,
    path,
    format: 'json',
    fields,
    ui: {
      allowedActions: {
        create: !protectedRecords,
        delete:
          !protectedRecords &&
          !['offering', 'person', 'article'].includes(name),
        createFolder: false,
        createNestedFolder: false,
      },
      beforeSubmit: async ({ values, cms, form }) => {
        try {
          const submission = resolveNativeSubmission(form, values, path);
          return await validateCurrentSave(
            values,
            name,
            project,
            cms,
            submission,
          );
        } catch (error) {
          // Native Form invokes this hook before createDocument/updateDocument's alert handler.
          if (!(error instanceof HomeSaveIssue && name === 'page' && values.contentId === 'home'))
            cms.alerts?.error(error instanceof Error ? error.message : 'The document could not be validated.');
          throw error;
        }
      },
    },
  };
}
