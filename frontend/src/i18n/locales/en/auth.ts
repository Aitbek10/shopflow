import type { TranslationOf } from '../../types';
import type { auth as ru } from '../ru/auth';

export const auth: TranslationOf<typeof ru> = {
  showPassword: 'Show password',
  hidePassword: 'Hide password',
  repeatPassword: 'Repeat password',
  newPassword: 'New password',
  // login
  loginTitle: 'Log in',
  loginDescription: 'Log in to place demo orders and see their history.',
  loginForm: 'Log in to your account',
  loggingIn: 'Logging in…',
  welcome: 'Hello, {name}!',
  loggedIn: 'You are logged in',
  forgotPassword: 'Forgot your password?',
  noAccount: 'No account yet? {link}',
  noticeCheckout: 'Log in to check out. The items in your cart will be kept and moved to your account.',
  noticeAdmin: 'Log in with an administrator account to open the admin panel.',
  noticeContinue: 'Log in to continue.',
  passwordChangedTitle: 'Password changed',
  passwordChangedText: 'Log in with your new password.',
  // registration
  registerDescription: 'Create an account to place demo orders. It takes a minute.',
  registerCheckoutNotice: 'After you sign up, the items in your cart will be kept and you can check out.',
  haveAccount: 'Already have an account? {link}',
  emailTaken: 'Is this your email? {link}.',
  emailTakenLink: 'Log in to your account',
  nameHint: 'How we should address you in your account.',
  passwordHint: 'At least 8 characters. Make up a new password — do not reuse one from another service.',
  registering: 'Creating your account…',
  registered: 'Account created, you are logged in to the demo store',
  registeredOnlyTitle: 'The account was created, but the automatic login failed',
  toLogin: 'Go to the login page',
  // forgot password
  forgotTitle: 'Password recovery',
  forgotDescription: 'Enter your account email and we will create a link for setting a new password.',
  remembered: 'Remembered your password? {link}',
  requestAccepted: 'Request accepted',
  requestAcceptedText:
    'If an active account with this email exists, we have created a password reset link. It is valid for a limited time.',
  requestAgain: 'Send the request again',
  sending: 'Sending…',
  getLink: 'Get the link',
  // new password from the reset link
  resetDescription: 'Make up a new password for your account. After the change you will need to log in again on all devices.',
  resetPasswordHint: 'At least 8 characters. Do not reuse a password from another service.',
  backToLogin: 'Back to login',
  savePassword: 'Save password',
  linkInvalid: 'The link is invalid or has expired',
  linkIncomplete: 'The link is incomplete',
  linkText: 'Request a new password reset link: it is valid for a limited time and works only once.',
  requestNewLink: 'Request a new link',
};
