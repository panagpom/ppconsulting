import type { TinaField } from 'tinacms';
import { LIMITS } from '../../packages/content/limits.mjs';
import type { ProjectConfig } from '../../packages/config/project.mjs';
import { text, object, prose } from '../fields/common';
import { correctionFields } from '../fields/composition';
import { ArticleAdvanced, ArticleAlt, ArticleCrop, ArticleFraming, ArticleSchedule } from '../fields/article-controls';
import { ArticlePreviewCategory, ArticlePreviewImage, ArticlePreviewRichField, ArticleVisualEditor } from '../fields/article-visual-editor';
import { nativeRichText } from '../fields/rich-text';
import { withTranslations } from '../i18n';
import { collection } from './common';
import { articleFilename } from './article-workflow';

const markRequired = (field: TinaField): TinaField => ({
  ...field,
  label: `${field.label ?? field.name} (required)`,
});

const required = ['title', 'description', 'body', 'status']
  .map(name => {
    const field = markRequired(prose.find(field => field.name === name)!);
    return name === 'body' || name === 'description'
      ? {...field,maxSearchIndexFieldLength:LIMITS[name]} : field;
  });
const publishAt: TinaField = {
  name: 'publishAt', type: 'datetime', label: 'Publication date', required: false,
  description: 'Leave blank to use the current date when publishing for the first time. To change an existing date, select a new one. A future date takes effect on the first site rebuild after that date.',
  ui: {component: ArticleSchedule, timeFormat: true},
};
const seo: TinaField = {
  ...text('seoDescription'),
  description: 'Optional. Uses the short introduction when left blank.',
  ui: {component: ArticleAdvanced},
};

const articleCollection = (project: ProjectConfig) => collection(
  'article',
  'content/articles',
  correctionFields(withTranslations([
    text('contentId', true), text('slug', true), ...required.slice(0, 3),
    {name:'createdAt', label:'Created on', type:'datetime', ui:{component:'hidden'}},
    object('image', [
      {name:'src', label:'Preview image', type:'image'},
      {name:'crop', label:'Crop', type:'string', options:['center', 'top', 'bottom'], ui:{component:ArticleCrop}},
    ]),
    {...text('imageAlt'), label:'Image description (alt text)', ui:{component:ArticleAlt}},
    {name:'imagePosition', label:'Image framing', type:'string', options:['center', 'left center', 'right center'], ui:{component:ArticleFraming}},
    text('category'), required[3], publishAt, seo,
    {...text('authorId', true), label:'Author'},
    {...text('offeringId', true), label:'Related service'},
    {name:'updatedAt', label:'Last updated', description:'Optional. Use for substantive revisions after publication.', type:'datetime', required:false, ui:{component:'hidden'}},
  ], project, ['status', 'publishAt', 'title', 'description', 'body', 'seoDescription', 'updatedAt', 'imageAlt', 'category'])),
  project,
);

export function article(project: ProjectConfig) {
  const config = articleCollection(project);
  if (!config.fields) throw Error('Article collection requires fields');
  const visualFields: Partial<Record<string, typeof ArticleVisualEditor>> = {
    title: ArticleVisualEditor,
    description: ArticlePreviewRichField,
    body: ArticlePreviewRichField,
    image: ArticlePreviewImage,
    category: ArticlePreviewCategory,
  };
  return {
    ...config,
    fields: config.fields.map(field => {
      const component = visualFields[field.name];
      return component ? {...field, ui:{...field.ui, component}} as TinaField : field;
    }),
    ui: {
      ...config.ui,
      defaultItem: () => ({status:'draft', description:nativeRichText(), body:nativeRichText()}),
      filename: {readonly:true, slugify:articleFilename, description:'Generated from the title.'},
    },
  };
}
