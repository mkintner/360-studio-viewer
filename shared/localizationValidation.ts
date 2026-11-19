import {z} from 'zod';
import {canonicalLocale} from './localization.js';
export const localeSchema=z.string().max(64).refine(value=>canonicalLocale(value)===value,'Use a canonical language code, such as en, es or fr-CA.');
export const translationSchema=z.object({value:z.string().max(10000),source:z.string().max(10000)}).strict();
const entity='[A-Za-z0-9_-]{1,128}',node='[A-Za-z0-9_-]{1,24}',state='(normal|hover|focus|pressed|visited|completed|disabled)';
const translationKey=new RegExp(`^(project::(name|description|brand)|(scene|level|link|spot|timeline|variant-set):${entity}:[a-z-]{1,40}|variant:${entity}:${entity}:label|maplink:${entity}:${entity}:label|timeline-caption:${entity}:${entity}:text|timeline-cue:${entity}:${entity}:name|layer:(link|spot):${entity}:${state}:${node}:text|vector:(link|spot):${entity}:${state}:(base|layer:${node}):${node}:text)$`);
export const localizationSchema=z.object({
  sourceLocale:localeSchema,defaultLocale:localeSchema,
  languages:z.array(z.object({tag:localeSchema,label:z.string().trim().min(1).max(80),direction:z.enum(['ltr','rtl'])}).strict()).min(1).max(32),
  entries:z.record(z.string().regex(translationKey),z.record(localeSchema,translationSchema).refine(value=>Object.keys(value).length<=31)).refine(value=>Object.keys(value).length<=100000),
}).strict();
