import type {SectionAppearance} from '../design-system/presentation.mjs';
import type {NewsletterSettings,NewsletterCopy} from './newsletter.mjs';
import type { DomainRecords,LocalizedDomainRecords } from './domain-contracts';
import type {MediaReference} from './media.mjs';
export interface PageTemplateMap {home:unknown;about:unknown;contact:unknown;standard:unknown;offerings:unknown;insights:unknown}
export type PageTemplate = keyof PageTemplateMap;
export type SectionType = keyof SectionCopyMap;
export type Surface = 'default'|'muted'|'accent';
export type Status = 'draft'|'published';
export interface Publication { status:Status; publishAt?:string }
export interface Link { label:string; href:string }
export interface Meta { title:string; seoDescription:string;noindex?:boolean }
export interface SectionCopyMap {
 hero:{eyebrow?:string;title:string;description:string;link?:Link;actions?:(Link&{caption?:string;icon?:'conversation'|'briefcase'|'arrow-right'|'mail'})[]};
 'rich-text':{eyebrow?:string;title:string;body:string};
 'offering-list':{eyebrow?:string;title:string;description:string;orbit?:(Link&{description:string;icon:'funding'|'accounting'|'payroll'|'advice'})[];link?:Link};
 'people-list':{eyebrow?:string;title:string;description:string};
 'article-list':{link?:Link;eyebrow?:string;title:string;description:string};
 faq:{eyebrow?:string;contactTitle?:string;link?:Link;title:string;description:string;items:{id:string;question:string;answer:string}[]};
 steps:{link?:Link;eyebrow?:string;title:string;description:string;items:{id:string;title:string;body:string}[]};
 'media-text':{eyebrow?:string;title:string;body:string;image?:{alt:string;caption?:string};link?:Link};
 gallery:{eyebrow?:string;title:string;description:string;items:{id:string;alt:string;caption?:string}[]};
 cta:{eyebrow?:string;title:string;description:string;link:Link};
}
export type SectionCopy = SectionCopyMap[SectionType];
export type SectionVariant = 'editorial'|'default'|'expanded'|'cards'|'reversed'|'featured'|'split'|'orbit'|'metrics'|'digest';
export interface SectionReference {id:string;_template:SectionType;variant:SectionVariant;enabled:boolean;appearance:SectionAppearance;media?:MediaReference;items?:{id:string;media?:MediaReference}[]}
export interface PageCopy {sections:Record<string,SectionCopy>}
export interface PageTranslation extends Publication {meta:Meta;copy:PageCopy}
export interface Page extends Publication {contentId:string;_template:PageTemplate;slug:string;meta:Meta;sections:SectionReference[];copy:PageCopy;translations:Record<string,PageTranslation>}
export interface EditorialCopy extends Publication {title:string;description:string;body:string;seoDescription:string}
export interface Offering extends EditorialCopy {audience?:'business'|'individual';number?:string;contentId:string;slug:string;translations:Record<string,EditorialCopy>}
export interface PersonCopy extends EditorialCopy {role:string}
export interface Person extends PersonCopy {contentId:string;slug:string;translations:Record<string,PersonCopy>}
export interface ArticleCopy extends EditorialCopy {imageAlt?:string;category?:string;updatedAt?:string}
export interface Article extends ArticleCopy {createdAt?:string;image?:MediaReference;imagePosition?:'center'|'left center'|'right center';contentId:string;slug:string;authorId?:string;offeringId?:string;translations:Record<string,ArticleCopy>}
export interface NavigationItem {label:string;pageId:string}
export interface SocialSettings {instagram:string;linkedin:string;facebook:string;whatsapp:string;showInHeader:boolean}
export interface ContactLink {id:'email'|'phone'|'instagram'|'linkedin'|'facebook'|'whatsapp';label:string;href:string;external:boolean}
export interface ContactChannels {direct:ContactLink[];social:ContactLink[];phoneText?:string;address?:string}
export interface SettingsCopy {accessibility?:import('../accessibility/settings.mjs').AccessibilitySettings;newsletterPrompt?:NewsletterSettings;social:SocialSettings;brand:{name:string;tagline:string;logo?:string;logoRetina?:string};legal:{businessName:string;privacyVersion:string;notice:string};contact:{email:string;phone:string;address:string};navigation:NavigationItem[]}
export interface SettingsTranslation {newsletterPrompt?:NewsletterCopy;brand:{tagline:string};legal:{notice:string};contact:{address:string};navigation:Record<string,string>}
export interface Settings extends SettingsCopy {translations:Record<string,SettingsTranslation>}
export interface Campaign {contentId:string;subject:string;intro:string;articleId?:string;interest:string}
export interface ContentSnapshot {settings:Settings;pages:Page[];offerings:Offering[];people:Person[];articles:Article[];campaigns:Campaign[];domains:DomainRecords;now:string}
export interface Alternate {locale:string;path:string}
export interface RouteFields {path:string;alternates:Alternate[]}
export type LocalizedSection = {[K in SectionType]:Omit<SectionReference,'_template'> & {_template:K;copy:SectionCopyMap[K]}}[SectionType];
export interface LocalizedPage extends Omit<Page,'translations'|'sections'|'copy'>,RouteFields {sections:LocalizedSection[]}
export type LocalizedOffering = Omit<Offering,'translations'> & RouteFields;
export type LocalizedPerson = Omit<Person,'translations'> & RouteFields;
export type LocalizedArticle = Omit<Article,'translations'> & RouteFields & {publishAt:string};
export interface LocalizedContent {locale:string;settings:SettingsCopy;pages:LocalizedPage[];offerings:LocalizedOffering[];people:LocalizedPerson[];articles:LocalizedArticle[];domains:LocalizedDomainRecords;feedPath:string|null}
interface RouteIdentity {contentId:string;locale:string;path:string;alternates:Alternate[]}
export type Route = RouteIdentity & ({kind:'page'|'offering'|'person'|'article'}|{kind:'domain';domain:string});

export type PersistedCopyEntry<K extends SectionType = SectionType> = K extends SectionType ? {id:string;_template:K} & SectionCopyMap[K] : never;
export interface PageDocumentCopy {sections:PersistedCopyEntry[]}
export interface PageDocumentTranslation extends Omit<PageTranslation,'copy'> {copy:PageDocumentCopy}
export interface PageDocument extends Omit<Page,'copy'|'translations'> {copy:PageDocumentCopy;translations:Record<string,PageDocumentTranslation>}
export interface SettingsDocumentTranslation extends Omit<SettingsTranslation,'navigation'> {navigation:NavigationItem[]}
export interface SettingsDocument extends Omit<Settings,'translations'> {translations:Record<string,SettingsDocumentTranslation>}
