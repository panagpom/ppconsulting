import {RegisteredFields} from '../fields/composition';

const primaryRoles = [
  {role:'textPrimary', el:'Κύριο κείμενο', en:'Primary text'},
  {role:'brandAccent', el:'Χρώμα έμφασης', en:'Brand accent'},
  {role:'surface', el:'Βασικό φόντο', en:'Main background'},
  {role:'surfaceMuted', el:'Ουδέτερο φόντο', en:'Muted background'},
  {role:'border', el:'Περιγράμματα', en:'Borders'},
  {role:'feedbackError', el:'Σφάλματα', en:'Errors'},
  {role:'feedbackSuccess', el:'Επιβεβαιώσεις', en:'Success'},
] as const;

export function ThemePalette({tinaForm, field, roles, greek}: {
  tinaForm:any;
  field:{name:string; label?:string; fields?:{name:string; label?:string}[]};
  roles:Record<string,string>;
  greek:boolean;
}) {
  const fields = field.fields ?? [];
  const byName = new Map(fields.map(item => [item.name,item]));
  const primary = new Map<string,string>();
  for (const {role,el,en} of primaryRoles) {
    const name = roles[role];
    if (byName.has(name) && !primary.has(name)) primary.set(name,greek ? el : en);
  }
  const renderColor = (item: (typeof fields)[number], label = item.label) =>
    <div key={item.name} data-palette-color={item.name}>
      <RegisteredFields tinaForm={tinaForm} fields={[{...item,label,name:`${field.name}.${item.name}`}]}/>
    </div>;
  const advanced = fields.filter(item => !primary.has(item.name));

  return <section className="cms-palette" aria-label={field.label}>
    <h2>{field.label}</h2>
    <div className="cms-palette-grid" data-palette-group="primary">
      {Array.from(primary,([name,label]) => renderColor(byName.get(name)!,label))}
    </div>
    {advanced.length > 0 && <details className="cms-palette-advanced">
      <summary>{greek ? 'Προχωρημένα' : 'Advanced'}</summary>
      <div className="cms-palette-grid" data-palette-group="advanced">
        {advanced.map(item => renderColor(item))}
      </div>
    </details>}
  </section>;
}
