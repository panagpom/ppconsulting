import { getDisabledDomainPages } from '../../packages/content/domain-registry.mjs';
import { createElement } from 'react';
import type { ProjectConfig } from '../../packages/config/project.mjs';
import { text, publication, meta } from '../fields/common';
import { pageReferences } from '../sections';
import {
  PageIdentityControls,
  createStandardPageDefaults,
} from '../fields/page-identity';
import { correctionFields } from '../fields/composition';
import { HomeVisualEditor } from '../fields/home-visual-editor';
import { pageCopy } from '../templates/pages';
import { withTranslations } from '../i18n';
import { collection } from './common';
import descriptor from '../../.generated/cms.json';
import { PAGE_TEMPLATES } from '../../packages/content/schemas.mjs';
const HiddenHomeField = () => null;

export function pages(p: ProjectConfig) {
  const { fields, ...base } = collection('page', 'content/pages', [], p, true);
  const excludedFiles = [...(!p.articles ? descriptor.articlePageFiles : []), ...getDisabledDomainPages(p).map(page => page.filename.slice(0, -5))];
  return {
    ...base,
    ui: {
      ...base.ui,
      allowedActions: { ...base.ui?.allowedActions, create: true },
    },
    ...(excludedFiles.length
      ? {
          match: {
            exclude: '@(' + excludedFiles.join('|') + ')',
          },
        }
      : {}),
    templates: PAGE_TEMPLATES.filter((t) => (p.articles || t !== 'insights')&&!getDisabledDomainPages(p).some(page=>page.template===t)).map(
      (name) => ({
        name,
        label: name,
        ...(name === 'standard'
          ? { ui: { defaultItem: () => createStandardPageDefaults(p.locale) } }
          : {}),
        fields: correctionFields(
          withTranslations(
            [
              { ...text('contentId'), ui: { component: name === 'home'
                ? (props: any) => createElement(HomeVisualEditor, {...props, project:p})
                : PageIdentityControls } },
              { ...text('slug'), ui: { component: PageIdentityControls } },
              ...publication,
              meta,
              pageReferences(p),
              pageCopy(),
            ],
            p,
            ['status', 'publishAt', 'meta', 'copy'],
          ),
        ).map(field => name === 'home' && ['sections','copy','meta'].includes(field.name)
          ? {...field,ui:{...field.ui,component:HiddenHomeField}} : field),
      }),
    ),
  };
}
