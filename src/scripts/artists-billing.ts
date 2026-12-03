// Checkout for artists.somedudes.xyz: RevenueCat's Web SDK with the Paddle app (Paddle is the Merchant of Record and
// shows its own checkout overlay). Loaded only when the API says payments are live, so the dashboard stays light.
import { Purchases, PurchasesError, ErrorCode, type Package } from '@revenuecat/purchases-js';
import { pickPackages, OFFERING_ID, type ArtistPackages } from '../lib/artistsApp';
import { T, lang } from '../lib/artistsI18n';

/** The Paddle app's public RevenueCat key: public by design (it only lists products and starts checkouts). */
const RC_PUBLIC_KEY = 'pdl_FwmKoRjPTJEkzsYtzKuYqDtiqkzQ';

export type Billing = {
  packages: ArtistPackages<Package>;
  /** null = the buyer closed the checkout. */
  buy(pkg: Package, email?: string): Promise<'bought' | null>;
  managementUrl(): Promise<string | null>;
};

export async function loadBilling(appUserId: string): Promise<Billing> {
  const p = Purchases.isConfigured() ? Purchases.getSharedInstance() : Purchases.configure({ apiKey: RC_PUBLIC_KEY, appUserId });
  if (p.getAppUserId() !== appUserId) await p.changeUser(appUserId);
  const offerings = await p.getOfferings();
  const offering = offerings.all[OFFERING_ID] ?? offerings.current;
  if (!offering) throw new Error(T('Checkout isn’t available right now. Try again later.'));
  return {
    packages: pickPackages(offering.availablePackages),
    async buy(pkg, email) {
      try {
        await p.purchase({ rcPackage: pkg, customerEmail: email, selectedLocale: lang(), defaultLocale: 'en' });
        return 'bought';
      } catch (e) {
        if (e instanceof PurchasesError && e.errorCode === ErrorCode.UserCancelledError) return null;
        throw new Error(e instanceof Error && e.message ? e.message : T('The payment didn’t go through. Nothing was charged.'));
      }
    },
    async managementUrl() {
      try { return (await p.getCustomerInfo()).managementURL; } catch { return null; }
    },
  };
}
