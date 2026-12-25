// Takes the place of src/duo/trial/pages.ts in the trial of the service: the same pages, with the accounts of the service.
import { pagesWith } from '../../../src/duo/DuoPage';
import { playersOn } from '../../../src/duo/service';

export const pageOf = pagesWith(playersOn({ rules: document.querySelector<HTMLMetaElement>('meta[name="rules"]')?.content ?? '' }));
