import type { TranslationOf } from '../../types';
import type { search as ru } from '../ru/search';

export const search: TranslationOf<typeof ru> = {
  label: 'Search the catalog',
  placeholder: 'Search products…',
  submit: 'Search',
  suggestions: 'Search suggestions',
  searching: 'Searching…',
  nothing: 'Nothing found — try another query.',
  didYouMean: 'Did you mean: {text}',
  categoryPrefix: 'Category:',
  showAll: 'Show all results',
  showAllFor: 'Show all results for “{query}”',
  // screen reader status
  statusFound: 'Suggestions: {items}. Use the up and down arrows to choose.',
  statusJoin: '{first} and {second}',
  statusNone: 'No suggestions.',
};
