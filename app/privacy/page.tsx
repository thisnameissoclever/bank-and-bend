import type { Metadata } from 'next';
import Link from 'next/link';
import styles from './privacy.module.css';

export const metadata: Metadata = {
  title: 'Privacy Policy | Bank & Bend',
};

const SHOW_AD_MEASUREMENT = false;

export default function PrivacyPage() {
  const showAdMeasurement = SHOW_AD_MEASUREMENT;
  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <nav className={styles.nav} aria-label="Site">
          <span className={styles.brand}>
            <img className={styles.brandMark} src="/favicon.svg" alt="" width={35} height={35} />
            Bank &amp; Bend
          </span>
          <Link className={styles.home} href="/">← Back to map</Link>
        </nav>
      </header>
      <main className={styles.main}>
        <h1>Bank &amp; Bend Privacy Policy</h1>
        <p>You can browse fishing spots without an account. The website and mobile apps store local map settings and offline spot data on your device and, if you sign in, your session.</p>
        <h2>Accounts and sign-in</h2>
        <p>You can sign in with Google, Apple, or an email address and password. Sign-in providers share your account ID, email address, and basic profile details to sign you in. Supabase handles authentication and stores your account, public username, favorites, visits, comments, photos, notification settings, and scoring preferences across devices.</p>
        <h2>Comments and photos</h2>
        <p>Signed-in users can save private comments and photos or post public comments and photos under their public username. Guests can post public text comments with a display name. We strip camera and GPS metadata from uploaded photos before storing them. Only public comments and public photos are sent to OpenAI&apos;s moderation API to screen for unsafe content before publication.</p>
        <h2>Location and notifications</h2>
        <p>If you allow location access, your device sends your coordinates and fishing destinations to FOSSGIS to estimate drive times. In the mobile apps, your phone keeps its last foreground position on the device only to check nearby notifications. Your GPS position and movement history never enter our database. If you enable notifications, we store your browser or device push token to send the updates you select.</p>
        {showAdMeasurement && (
          <>
            <h2>Measuring ads</h2>
            <p>With your permission, we use an ad click ID only to measure whether an OpenAI or TikTok ad led you to sign up or use Directions. We keep the ID for your browser session and send it, the action, and the time to the platform whose ad you clicked. We don&apos;t include your email, Google profile, location, or fishing spots in these reports. The platform may also use the reports to improve ad delivery and targeting.</p>
          </>
        )}
        <h2>Sharing and deletion</h2>
        <p>Vercel hosts the site and APIs, and map providers receive requests for the areas you view. We do not sell your personal information.</p>
        <p>You can delete your account and saved data anytime in Account &amp; settings, at <a href="/account/delete">bankandbend.com/account/delete</a>, or by emailing <a href="mailto:support@bankandbend.com">support@bankandbend.com</a>.</p>
      </main>
    </div>
  );
}
