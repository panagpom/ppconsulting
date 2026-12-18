import type {ReactNode} from 'react';
import type {ScreenPlugin, TinaCMS} from 'tinacms';
import {cmsStyles} from './styles';
import registry from '../../packages/design-system/themes.generated.json';
import {validateTheme} from '../../packages/design-system/theme-validation.mjs';
import type {Theme} from '../../packages/design-system/theme.mjs';
import type {ProjectConfig} from '../../packages/config/project.mjs';
import settings from '../../content/settings/site.json';
import {parseMediaSource} from '../../packages/content/media.mjs';

type IconName = 'page'|'article'|'media'|'settings'|'arrow';
const paths: Record<IconName, ReactNode> = {
  page:<><path d="M3 10.5 12 3l9 7.5V21H3z"/><path d="M9 21v-7h6v7"/></>,
  article:<><path d="M6 3h8l4 4v14H6z"/><path d="M14 3v5h5M9 12h6m-6 4h6"/></>,
  media:<><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8" cy="9" r="1.25"/><path d="m3 17 5-4 3 2 4-5 6 6"/></>,
  settings:<><path d="M5 6h14M5 12h14M5 18h14"/><circle cx="9" cy="6" r="2" fill="var(--cms-selection)"/><circle cx="15" cy="12" r="2" fill="var(--cms-selection)"/><circle cx="11" cy="18" r="2" fill="var(--cms-selection)"/></>,
  arrow:<path d="M4 12h15m-6-6 6 6-6 6"/>,
};

function WorkspaceIcon({name,className}: {name:IconName;className?:string}) {
  return <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
}

function Workspace({articles}: {articles:boolean}) {
  const links: {name:string; description:string; icon:IconName; href:string}[] = [
    {name:'Σελίδες',description:'Επεξεργασία τίτλων, ενοτήτων και περιεχομένου.',icon:'page',href:'#/collections/page/~'},
    ...(articles ? [{name:'Άρθρα',description:'Νέα άρθρα, πρόχειρα και δημοσιεύσεις.',icon:'article' as const,href:'#/collections/article/~'}] : []),
    {name:'Πολυμέσα',description:'Εικόνες και αρχεία του ιστοτόπου.',icon:'media',href:'#/screens/media_manager'},
    {name:'Ρυθμίσεις',description:'Στοιχεία επιχείρησης, πλοήγηση και newsletter.',icon:'settings',href:'#/collections/edit/settings/site'},
  ];
  const brand = settings.brand;
  const logo = brand.logo ? parseMediaSource(brand.logo).src : undefined;
  return <main className="cms-workspace" aria-labelledby="cms-workspace-title">
    <header className="cms-workspace-hero">
      <div>
        <h1 id="cms-workspace-title">Διαχείριση περιεχομένου</h1>
        <p>Επεξεργάσου την Αρχική και δες τις αλλαγές πριν τις αποθηκεύσεις.</p>
        <a className="cms-workspace-primary" href="#/collections/edit/page/home">
          Επεξεργασία αρχικής <WorkspaceIcon name="arrow"/>
        </a>
      </div>
      {logo && <div className="cms-workspace-brand"><img src={logo} alt={brand.name} width="120" height="105"/></div>}
    </header>
    <section aria-labelledby="cms-workspace-links">
      <h2 id="cms-workspace-links">Γρήγορη πρόσβαση</h2>
      <ul className="cms-workspace-links">{links.map(link => <li key={link.href}>
        <a className="cms-workspace-card" href={link.href}>
          <span className="cms-workspace-icon"><WorkspaceIcon name={link.icon}/></span>
          <div><h3>{link.name}</h3><p>{link.description}</p></div>
          <WorkspaceIcon name="arrow"/>
        </a>
      </li>)}</ul>
    </section>
  </main>;
}

const roles = {
  surface:'surface', canvas:'surfaceMuted', selection:'noticeSurface', ink:'textPrimary', muted:'textMuted',
  accent:'brandAccent', action:'actionPrimary', 'action-hover':'actionHover', 'on-action':'onAction',
  line:'border', control:'controlBorder', focus:'focus', danger:'feedbackError', 'danger-surface':'errorSurface',
  success:'feedbackSuccess', 'success-surface':'successSurface',
};

function setView() {
  const route = window.location.hash;
  document.documentElement.dataset.ppCmsView = route.startsWith('#/collections/')
    && !/^#\/collections\/(edit|new)\//.test(route) ? 'collection' : 'editor';
}

export function installCMSDesign(cms: TinaCMS, project: ProjectConfig) {
  if (typeof document === 'undefined') return cms;
  const theme = validateTheme((registry as Record<string,Theme>)[project.design.theme]);
  // Reuse the published brand palette while keeping editorial spacing and radii independent.
  const variables = Object.entries(roles).map(([name, role]) => `--cms-${name}:${theme.primitiveColors[theme.semanticColors[role]]};`).join('');
  const previous = document.getElementById('ppconsulting-cms-design');
  const style = previous ?? document.createElement('style');
  style.id = 'ppconsulting-cms-design';
  style.textContent = `html[data-pp-cms]{${variables}}` + cmsStyles;
  if (!previous) {
    document.head.appendChild(style);
    window.addEventListener('hashchange',setView);
  }
  document.documentElement.dataset.ppCms = '';
  document.title = `${settings.brand.name} · CMS`;
  setView();

  const screen: ScreenPlugin = {
    __type:'screen',
    name:'PPConsulting CMS',
    Icon:({className}: {className?:string}) => <WorkspaceIcon name="page" className={className}/>,
    Component:() => <Workspace articles={project.articles}/>,
    layout:'fullscreen',
    navCategory:'Dashboard',
  };
  cms.plugins.add(screen);
  if (!window.location.hash || window.location.hash === '#/')
    window.history.replaceState(window.history.state,'','#/screens/ppconsulting_cms');
  return cms;
}
