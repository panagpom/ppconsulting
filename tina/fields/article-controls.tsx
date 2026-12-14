import {createElement as h, lazy, Suspense, useEffect, useMemo, useState} from 'react';
import {RegisteredFields, useValues} from './composition';

type Field = {name: string; label?: string | boolean; fields?: Field[]; component?: unknown};
type GroupProps = {tinaForm?: {fields: Field[]}; field: Field};

function nativeField({tinaForm, field}: GroupProps, name: string, component: unknown) {
  if (!tinaForm) throw Error('Missing native article form');
  const parents = field.name.split('.').slice(0, -1);
  const siblings = parents.reduce<Field[]>((fields, parent) => fields.find(item => item.name === parent)?.fields ?? [], tinaForm.fields);
  const source = siblings.find(item => item.name === name);
  if (!source) throw Error('Missing native article field ' + name);
  return {...source, name: [...parents, name].join('.'), component};
}

function disclosure(title: string, content: ReturnType<typeof h>) {
  return h('details', {className: 'mb-5 rounded border p-3'},
    h('summary', {className: 'cursor-pointer font-medium'}, title),
    content,
  );
}

export function ArticleSchedule(props: GroupProps) {
  const fields = useMemo(() => [nativeField(props, 'publishAt', 'date')], [props.tinaForm, props.field.name]);
  return disclosure('Schedule publication (optional)', h(RegisteredFields, {
    tinaForm: props.tinaForm,
    fields,
  }));
}

function imageField(props: GroupProps, component: string) {
  const values = useValues(props.tinaForm);
  const name = props.field.name.split('.').at(-1)!;
  const fields = useMemo(() => [nativeField(props, name, component)], [props.tinaForm, props.field.name, component]);
  return values.image?.src ? h(RegisteredFields, {
    tinaForm: props.tinaForm, fields,
  }) : null;
}

export function ArticleCrop(props: GroupProps) { return imageField(props, 'select'); }
export function ArticleFraming(props: GroupProps) { return imageField(props, 'select'); }
export function ArticleAlt(props: GroupProps) { return imageField(props, 'text'); }

type Relation = {id: string; title: string};
const RelationSelect = lazy(async () => {
  const {useCMS} = await import('tinacms');
  return {
    default: ({input, field}: {input: {name: string; value: string; onChange: (event: unknown) => void; onBlur: () => void}; field: Field}) => {
      const {api: {tina}} = useCMS();
      const kind = field.name === 'authorId' ? 'person' : 'offering';
      const [options, setOptions] = useState<Relation[]>();
      const [error, setError] = useState(false);
      useEffect(() => {
        let cancelled = false;
        const load = async () => {
          if (!tina) throw Error('Tina connection unavailable');
          const records: Relation[] = [];
          let after: string | null = null;
          do {
            const response: any = await tina.request(
              `query ArticleRelation($after:String){${kind}Connection(first:100,after:$after){edges{node{... on Document{_values}}}pageInfo{hasNextPage endCursor}}}`,
              {variables: {after}},
            );
            const {edges, pageInfo} = response[kind + 'Connection'];
            for (const {node} of edges) {
              const {contentId, title} = node._values;
              if (typeof contentId === 'string' && typeof title === 'string') records.push({id: contentId, title});
            }
            if (pageInfo.hasNextPage && (!pageInfo.endCursor || pageInfo.endCursor === after)) throw Error('Invalid relation page');
            after = pageInfo.hasNextPage ? pageInfo.endCursor : null;
          } while (after && !cancelled);
          if (!cancelled) setOptions(records.sort((a, b) => a.title.localeCompare(b.title)));
        };
        void load().catch(() => { if (!cancelled) setError(true); });
        return () => { cancelled = true; };
      }, [tina, kind]);
      return h('label', {className: 'block mb-4'}, field.label,
        h('select', {...input, value: input.value || '', disabled: !options, className: 'block w-full rounded border p-2'},
          h('option', {value: ''}, error ? 'Could not load choices' : options ? 'None' : 'Loading…'),
          input.value && !options?.some(option => option.id === input.value)
            ? h('option', {value: input.value}, input.value) : null,
          options?.map(({id, title}) => h('option', {key: id, value: id}, title)),
        ),
      );
    },
  };
});

function ArticleRelation(props: React.ComponentProps<typeof RelationSelect>) {
  return h(Suspense, {fallback: null}, h(RelationSelect, props));
}

export function ArticleAdvanced(props: GroupProps) {
  const [open, setOpen] = useState(false);
  const fields = useMemo(() => [
    nativeField(props, 'seoDescription', 'text'),
    nativeField(props, 'updatedAt', 'date'),
    ...(!props.field.name.includes('.') ? [
      nativeField(props, 'authorId', ArticleRelation),
      nativeField(props, 'offeringId', ArticleRelation),
    ] : []),
  ], [props.tinaForm, props.field.name]);
  return h('details', {className: 'mb-5 rounded border p-3', onToggle: (event: React.SyntheticEvent<HTMLDetailsElement>) => setOpen(event.currentTarget.open)},
    h('summary', {className: 'cursor-pointer font-medium'}, 'Advanced (optional)'),
    open && h(RegisteredFields, {tinaForm: props.tinaForm, fields}),
  );
}
