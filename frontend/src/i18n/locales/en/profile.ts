import type { TranslationOf } from '../../types';
import type { profile as ru } from '../ru/profile';

export const profile: TranslationOf<typeof ru> = {
  navLabel: 'Account area',
  navProfile: 'Profile',
  description: 'Your demo store account: details, password and demo order history.',
  loading: 'Loading your profile…',
  role: 'Role',
  roleAdmin: 'Administrator',
  roleCustomer: 'Shopper',
  registeredAt: 'Registered',
  // demo account
  demoTitle: 'Demo account',
  demoAdminText:
    'You are logged in to the shared demo administrator account. It is view only: the name, password and store data cannot be changed here.',
  demoShopperText:
    'You are logged in to a temporary demo account without an email and password. The cart, favorites and demo orders work as usual, but the name and password cannot be changed, and you will not be able to log in to this account again after logging out.',
  demoRegisterText:
    'To keep a profile of your own and leave reviews, sign up — it is free and involves no real purchases either.',
  // name
  personal: 'Personal details',
  nameHint: 'Shown in the site header and in the demo project admin panel.',
  nameSaved: 'Name saved',
  nameRemoved: 'Name removed from your profile',
  undo: 'Cancel',
  // password
  passwordTitle: 'Change password',
  passwordText: 'After the password change you will be logged out on other devices and in other browsers.',
  currentPassword: 'Current password',
  newPasswordHint: 'At least 8 characters.',
  repeatNewPassword: 'Repeat new password',
  changePassword: 'Change password',
  savingPassword: 'Saving the password…',
  passwordChanged: 'Password changed. Other sessions have been ended.',
  // side cards
  quickLinks: 'Quick links',
  ordersText: 'Statuses and contents of your demo orders; cancel the unpaid ones.',
  toOrders: 'Go to orders',
  adminText: 'Products, categories, orders and users of the demo store.',
  openAdmin: 'Open admin panel',
};
