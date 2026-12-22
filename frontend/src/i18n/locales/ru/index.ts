import { common } from './common';
import { ui } from './ui';
import { layout } from './layout';
import { search } from './search';
import { demo } from './demo';
import { orderStatus } from './orderStatus';
import { errors } from './errors';
import { validation } from './validation';
import { home } from './home';
import { catalog } from './catalog';
import { product } from './product';
import { compare } from './compare';
import { reviews } from './reviews';
import { cart } from './cart';
import { checkout } from './checkout';
import { orders } from './orders';
import { favorites } from './favorites';
import { auth } from './auth';
import { profile } from './profile';

/** Russian dictionary: the source of truth for keys, parameters and the shape of the others. */
export const ru = {
  common,
  ui,
  layout,
  search,
  demo,
  orderStatus,
  errors,
  validation,
  home,
  catalog,
  product,
  compare,
  reviews,
  cart,
  checkout,
  orders,
  favorites,
  auth,
  profile,
} as const;
