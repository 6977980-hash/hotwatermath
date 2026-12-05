<?php
/**
 * /privacy-policy: AdSense/GA4 compliant (CLAUDE.md §7): Google named as a third-party vendor,
 * advertising cookies explained, opt-out links, consent message, link to Google's partner-sites page.
 * Sentences about GA4/AdSense switch on automatically when their IDs are set in data/site.json.
 */
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}
$hwm_email   = (string) hwm_site( 'contact.email' );
$hwm_brand   = (string) hwm_site( 'brand' );
$hwm_ga_on   = '' !== (string) hwm_site( 'integrations.ga4Id' );
$hwm_ads_on  = '' !== (string) hwm_site( 'integrations.adsenseClient' );
$hwm_gtm_on  = '' !== hwm_gtm_id();
?>
<p>This policy explains what <?php echo esc_html( $hwm_brand ); ?> (<?php echo esc_html( (string) hwm_site( 'domain' ) ); ?>) collects when you use the site, who else is involved, and the choices you have. The site is run by <?php echo esc_html( (string) hwm_site( 'author.name' ) ); ?>. Questions: <a href="mailto:<?php echo esc_attr( $hwm_email ); ?>"><?php echo esc_html( $hwm_email ); ?></a>.</p>

<h2>What you type into a calculator</h2>
<p>Our calculators run in your web browser. The values you enter, such as your household size, state or serial number, are not sent to us or stored by us. If you use "Share link", your inputs are placed in the link itself, so anyone you send the link to can see them.</p>
<p>The "Read the label from a photo" button reads your photo inside your browser. The photo is not uploaded to us or anyone else and is not stored. To load faster next time, your browser keeps the text recognition model (not your photo) in its own storage; clearing your site data removes it.</p>

<h2>Information collected automatically</h2>
<ul>
	<li><strong>Server logs.</strong> Like every website, our web host receives technical data with each request: IP address, browser type, the page requested, the referring page and the time. The host uses it to deliver pages, keep the site secure and fix problems. We do not use it to identify you.</li>
	<li><strong>Caching.</strong> Pages are served from a cache to make them fast. The cache does not set tracking cookies for visitors.</li>
	<li><strong>No accounts, no comments, no contact form.</strong> You cannot create an account or post comments, and there is no contact form. If you email us, we receive your email address and message and use them only to reply. The only forms are the optional email lists and the failure report, described below.</li>
</ul>

<h2>Analytics: Google Analytics</h2>
<p><?php echo $hwm_ga_on ? 'We use' : 'We plan to use'; ?> Google Analytics 4, a service from Google LLC, to count visits and see which pages and calculators are used. Google Analytics uses cookies and similar technology to collect information such as pages viewed, approximate location, device type and how you reached the site. When a calculator gives a result, we may record a general event, for example which tool was used and a broad range of the inputs, never the exact values you typed.</p>
<p>Where the law requires your consent, such as in the European Economic Area, the UK and Switzerland, analytics cookies stay off until you agree (Google Consent Mode). You can also block Google Analytics with the <a href="https://tools.google.com/dlpage/gaoptout" rel="noopener">Google Analytics opt-out browser add-on</a>. Read <a href="https://support.google.com/analytics/answer/6004245" rel="noopener">how Google Analytics safeguards data</a>.</p>

<?php if ( $hwm_gtm_on ) : ?>
<h2>Tag management: Google Tag Manager</h2>
<p>We use Google Tag Manager, a Google service, to load and manage the Google tags described on this page. Tag Manager itself does not set cookies or build a profile of you; the tags it loads follow the same consent settings as above. We use it only for Google's own analytics and advertising tags. Read the <a href="https://marketingplatform.google.com/about/analytics/tag-manager/use-policy/" rel="noopener">Google Tag Manager use policy</a>.</p>

<?php endif; ?>
<h2>Advertising: Google AdSense</h2>
<p><?php echo $hwm_ads_on ? 'This site shows' : 'Once approved, this site will show'; ?> ads served by Google AdSense. Google is a third-party vendor, and it uses cookies to serve ads on this site.</p>
<ul>
	<li>Google's use of advertising cookies enables it and its partners to serve ads to you based on your visit to this site and/or other sites on the internet.</li>
	<li>Other third-party vendors and ad networks may also serve ads on this site and may use cookies to do so.</li>
	<li>You may opt out of personalized advertising by visiting Google's <a href="https://myadcenter.google.com/" rel="noopener">My Ad Center (Ads Settings)</a>. In Europe you can also manage choices for many ad companies at <a href="https://www.youronlinechoices.eu/" rel="noopener">youronlinechoices.eu</a>.</li>
	<li>Read <a href="https://policies.google.com/technologies/partner-sites" rel="noopener">How Google uses information from sites or apps that use our services</a> and <a href="https://policies.google.com/technologies/ads" rel="noopener">how Google uses cookies in advertising</a>.</li>
</ul>
<p>Ads and advertisers never affect what our calculators say. See the <a href="<?php echo esc_url( hwm_url( 'affiliate-disclosure' ) ); ?>">affiliate disclosure</a> and <a href="<?php echo esc_url( hwm_url( 'editorial-policy' ) ); ?>">editorial policy</a>.</p>

<h2>Your consent choices</h2>
<p>Consent messages on this site are provided by Google's own consent management tool (Google AdSense "Privacy &amp; messaging"), which is certified for this purpose. Visitors from the European Economic Area, the UK and Switzerland are asked before advertising and analytics cookies are used; until you choose, Google tags run with consent set to "denied". Visitors from US states with privacy laws are shown an option to opt out of the sale or sharing of personal information for targeted advertising. You can change your choice at any time through the privacy link shown by that message.</p>
<p>You can also delete or block cookies in your browser settings. The calculators still work without cookies.</p>

<h2>Affiliate links</h2>
<p>Some sizing results may show labeled links to retailers. If you click one, the retailer may set its own cookies to record that you came from our site, under its own privacy policy. We do not receive your name or what you bought.</p>

<h2 id="email-lists">Email lists and the failure report</h2>
<p>Two optional email lists are run by us on our own site, with no outside email service: <strong>water heater recall alerts</strong> (we email you when a new U.S. CPSC water heater recall names the brand you chose, or any brand) and the <strong>Heater Health Reminder</strong> (we email you when a maintenance job for the heater you described is due, and once when it is time to plan a replacement).</p>
<ul>
	<li><strong>What we store.</strong> Your email address, the list, the answers in the signup form (the brand; or the heater type, install month and year and water type), the dates you signed up and confirmed, and which reminders we have sent. We do not store your IP address with it.</li>
	<li><strong>Double opt-in.</strong> Nothing is sent until you click the link in the confirmation email and press the confirm button. An unconfirmed address is never emailed again after that one message.</li>
	<li><strong>Unsubscribe.</strong> Every email has a one-click unsubscribe link. Unsubscribing deletes your address from that list. You can also ask us to delete it at <a href="mailto:<?php echo esc_attr( $hwm_email ); ?>"><?php echo esc_html( $hwm_email ); ?></a>.</li>
	<li><strong>Use.</strong> We use your address only to send the emails you asked for. We do not sell, rent or share it, and the emails carry no ads and no affiliate links. Emails are sent from our mailbox at our web host.</li>
	<li><strong>Failure report.</strong> The water heater failure report asks no name or email. We store the answers and the date, and publish only totals across many reports, never a single report or the optional note.</li>
	<li><strong>Spam protection.</strong> To stop abuse, the forms keep a short-lived, one-way code made from your connection's address for one hour, then it is deleted. It cannot be turned back into the address.</li>
</ul>

<h2>Embedded calculators</h2>
<p>If you use one of our calculators embedded on another website, that website's own privacy policy also applies to your visit there.</p>

<h2>Children</h2>
<p>This site is meant for adults planning home purchases. It is not directed at children under 13, and we do not knowingly collect information from them.</p>

<h2>Your rights</h2>
<p>Depending on where you live, you may have the right to ask what personal information we hold about you, to correct it or to delete it. We run no accounts; we hold only any emails you sent us and, if you signed up, your email list entry described above. Write to <a href="mailto:<?php echo esc_attr( $hwm_email ); ?>"><?php echo esc_html( $hwm_email ); ?></a> and we will respond. For data held by Google, use your Google account settings or <a href="https://policies.google.com/privacy" rel="noopener">Google's privacy policy</a>.</p>

<h2>Changes to this policy</h2>
<p>If we add a new service that collects data, we will update this page first and change the "Last updated" date below.</p>
