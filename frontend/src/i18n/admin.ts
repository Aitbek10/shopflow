/**
 * i18n entry point of the admin area (pages/admin/**): the same API as './index', plus the admin
 * dictionaries. They live in the chunk of the lazy admin pages, so storefront visitors never
 * download them. Admin files must import from here, otherwise "admin*" keys are not registered
 * (checked by i18n/sources.test.ts).
 */
import { enAdminArea } from './locales/en/adminArea';
import { ruAdminArea } from './locales/ru/adminArea';
import { addNamespaces } from './translate';

addNamespaces({ ru: ruAdminArea, en: enAdminArea });

export * from './index';
