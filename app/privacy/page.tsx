import type { Metadata } from 'next';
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
          <a className={styles.home} href="/">← Back to map</a>
        </nav>
      </header>
      <main className={styles.main}>
        <h1>Bank &amp; Bend Privacy Policy</h1>
        <p>You can browse fishing spots without an account. Your browser stores map settings and, if you sign in, a session cookie.</p>
        <h2>Google sign-in</h2>
        <p>Google shares your account ID, email address, and basic profile information, such as your name and profile photo. We use this information to sign you in and connect you to your saved data. Supabase handles sign-in and stores your account information, favorites, visits, private comments, and preferences so you can use them across devices.</p>
        <h2>Location</h2>
        <p>If you allow location access, we use your position to find nearby spots. Your browser sends your coordinates and fishing destinations to FOSSGIS to estimate drive times. We don’t save your GPS position or movement history in our database.</p>
        {showAdMeasurement && (
          <>
            <h2>Measuring ads</h2>
            <p>With your permission, we use an ad click ID only to measure whether an OpenAI or TikTok ad led you to sign up or use Directions. We keep the ID for your browser session and send it, the action, and the time to the platform whose ad you clicked. We don&apos;t include your email, Google profile, location, or fishing spots in these reports. The platform may also use the reports to improve ad delivery and targeting.</p>
          </>
        )}
        <h2>Sharing and deletion</h2>
        <p>Vercel hosts the site. Map providers receive requests for the areas you view. We don’t sell your personal information.</p>
        <p>We keep your account data until you delete it or ask us to remove it. For privacy questions or deletion requests, email <a href="mailto:support@bankandbend.com">support@bankandbend.com</a>.</p>
      </main>
    </div>
  );
}
