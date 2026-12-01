import type { TinaField } from 'tinacms';
import type { ProjectConfig } from '../packages/config/project.mjs';
export function withTranslations(fields:TinaField[],project:ProjectConfig,localizedNames:string[]):TinaField[] {
 const translations = project.languages.filter(language => language.code !== project.locale);
 if (!translations.length) return fields;
 return [...fields,{name:'translations',label:'Translations',type:'object',fields:translations.map(l=>({name:l.code.replaceAll('-','_'),label:l.label,type:'object',fields:fields.filter(f=>localizedNames.includes(f.name))}))}];
}
