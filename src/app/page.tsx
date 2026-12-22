'use client';

import KoraHomePage from './kora/page';

/**
 * Root app entry (/) renders HeyPal Home directly so Android & web cold launches
 * always land on Home — never on the Money tab.
 */
export default function RootHomePage() {
  return <KoraHomePage />;
}
