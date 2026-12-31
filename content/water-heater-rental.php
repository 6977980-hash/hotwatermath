<?php
/**
 * /water-heater-rental/ (tool added 2026-12-31): rent a water heater or buy one?
 * Math: assets/js/formulas.js rentVsBuy and the shared cost model (cost-model.js) via assets/js/rent-or-buy.js.
 * Numbers: data/water-heater-rental.json (published rental prices) and data/computed/water-heater-rental.json.
 */
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}
$hwm_c   = 'computed/water-heater-rental';
$hwm_r   = 'water-heater-rental';
$hwm_v   = static fn( string $path ): string => esc_html( hwm_value( $hwm_c, 'figures.' . $path ) );
$hwm_din = (array) hwm_raw( $hwm_c, 'defaultInputs' );
$hwm_p   = array_column( (array) hwm_raw( $hwm_r, 'programs' ), null, 'id' );
$hwm_src = static fn( string $id ): string => '<a href="' . esc_url( (string) ( $hwm_p[ $id ]['sourceUrl'] ?? '' ) ) . '" rel="noopener">' . esc_html( (string) ( $hwm_p[ $id ]['provider'] ?? '' ) ) . '</a>';

/* ---------- calculator inputs ---------- */
ob_start();
?>
<div class="field-grid field-grid--stack">
	<div class="field">
		<label for="rb-rent">Monthly rent ($)</label>
		<input id="rb-rent" name="monthlyRent" type="text" inputmode="decimal" maxlength="6" autocomplete="off" value="<?php echo esc_attr( $hwm_v( 'defaultRent' ) ); ?>">
	</div>
	<div class="field">
		<label for="rb-years">Years you need the heater</label>
		<input id="rb-years" name="years" type="text" inputmode="decimal" maxlength="2" autocomplete="off" value="<?php echo esc_attr( (string) ( $hwm_din['years'] ?? '' ) ); ?>">
	</div>
	<div class="field">
		<label for="rb-heater">Heater you would buy instead</label>
		<select id="rb-heater" name="heater">
			<?php foreach ( (array) hwm_raw( $hwm_c, 'client.heaters' ) as $hwm_h ) : ?>
				<option value="<?php echo esc_attr( (string) $hwm_h['id'] ); ?>"<?php selected( (string) $hwm_h['id'], (string) ( $hwm_din['heater'] ?? '' ) ); ?>><?php echo esc_html( (string) $hwm_h['label'] ); ?></option>
			<?php endforeach; ?>
		</select>
	</div>
	<div class="field">
		<label for="rb-state">Your state</label>
		<select id="rb-state" name="state">
			<?php foreach ( (array) hwm_raw( 'computed/water-heater-cost-calculator', 'stateOptions' ) as $hwm_s ) : ?>
				<option value="<?php echo esc_attr( (string) $hwm_s['id'] ); ?>"<?php selected( (string) $hwm_s['id'], (string) ( $hwm_din['state'] ?? '' ) ); ?>><?php echo esc_html( (string) $hwm_s['name'] ); ?></option>
			<?php endforeach; ?>
		</select>
	</div>
</div>
<details class="disclosure">
	<summary>Contract details and your own quote (optional)</summary>
	<div class="field-grid">
		<div class="field">
			<label for="rb-upfront">Up-front rental charge ($) <span class="hint">Installation or sign-up, if you pay it.</span></label>
			<input id="rb-upfront" name="upfront" type="text" inputmode="decimal" maxlength="6" autocomplete="off">
		</div>
		<div class="field">
			<label for="rb-increase">Rent increase a year (%) <span class="hint">See your contract.</span></label>
			<input id="rb-increase" name="increase" type="text" inputmode="decimal" maxlength="5" autocomplete="off">
		</div>
		<div class="field">
			<label for="rb-tax">Sales tax on the rent (%)</label>
			<input id="rb-tax" name="salesTax" type="text" inputmode="decimal" maxlength="5" autocomplete="off">
		</div>
		<div class="field">
			<label for="rb-price">Your installed quote to buy ($) <span class="hint">Replaces our estimate.</span></label>
			<input id="rb-price" name="buyPrice" type="text" inputmode="decimal" maxlength="7" autocomplete="off">
		</div>
	</div>
</details>
<p class="hint">Assumed; change if you know yours: the rent is one utility's published starting price, and the purchase is our typical installed price with the permit.</p>
<?php
echo hwm_tool_data_script( 'hwm-cost-data', 'computed/water-heater-cost-calculator' ); // phpcs:ignore -- JSON encoded with JSON_HEX_TAG.
echo hwm_tool_data_script( 'hwm-rb-data', $hwm_c ); // phpcs:ignore -- JSON encoded with JSON_HEX_TAG.
$calculator_inputs = (string) ob_get_clean();

$next_steps = array(
	array( 'slug' => 'water-heater-cost-calculator', 'text' => 'Water heater cost calculator', 'why' => 'price the purchase line by line for your state' ),
	array( 'slug' => 'water-heater-quote-checker', 'text' => 'Water heater quote checker', 'why' => 'see if an installation quote is fair before you decide' ),
	array( 'slug' => 'repair-or-replace-water-heater', 'text' => 'Repair or replace your water heater', 'why' => 'if the heater you have may still be worth fixing' ),
);
$related = array( 'water-heater-cost-calculator', 'water-heater-quote-checker', 'water-heater-installation-cost', 'how-long-does-a-water-heater-last' );
?>
<p class="notice"><strong>Where these prices come from.</strong> We read each rental price on the provider's own page and list the date under Sources. The purchase price comes from our cost model, <a href="<?php echo esc_url( hwm_url( 'methodology' ) . '#water-heater-rental' ); ?>">checked against U.S. Department of Energy figures</a>. Providers are listed as data, not as recommendations, and none of them pays us.</p>

<h2>How much does it cost to rent a water heater?</h2>
<p>The U.S. programs we checked charge from $<?php echo $hwm_v( 'lowRent' ); // phpcs:ignore ?> to about $<?php echo $hwm_v( 'highRent' ); // phpcs:ignore ?> a month, before sales tax. The lowest prices come from a public power district and an electric cooperative. The highest is for a 75-gallon gas tank. Most of them include standard installation and repairs.</p>
<?php echo hwm_table( $hwm_c, 'programs' ); // phpcs:ignore -- escaped in the part. ?>
<p>This is a short list, not a survey. It covers the providers whose price we could read on their own page. If your gas or electric utility is not here, ask it directly.</p>
<dl>
	<dt>Water heater rental (or lease)</dt>
	<dd>A contract in which a company owns the heater in your home. You pay each month for as long as you keep it, and the company repairs or replaces it.</dd>
	<dt>Break-even month</dt>
	<dd>The month in which all the rent you have paid passes what it would have cost to buy and look after the same heater.</dd>
</dl>

<h2>Is it cheaper to rent or buy a water heater?</h2>
<p>Buying is usually cheaper if you stay more than a few years. A 50-gallon gas tank costs about $<?php echo $hwm_v( 'gas50' ); // phpcs:ignore ?> installed at U.S. average prices, and an electric one about $<?php echo $hwm_v( 'electric50' ); // phpcs:ignore ?>. A typical tank lasts <?php echo $hwm_v( 'life' ); // phpcs:ignore ?> years, so most rents pass that price long before the heater wears out.</p>
<?php echo hwm_table( $hwm_c, 'breakEven' ); // phpcs:ignore ?>
<p>Very low rents are the exception. At $<?php echo $hwm_v( 'tableLow' ); // phpcs:ignore ?> a month, the rent does not catch up within <?php echo $hwm_v( 'horizonYears' ); // phpcs:ignore ?> years, because an owner has to buy a new tank every <?php echo $hwm_v( 'life' ); // phpcs:ignore ?> years or so.</p>

<h2>Four real rental prices, worked out over 10 years</h2>
<p>The same math gives different answers for different programs. The two low-cost programs, one public and one member-owned, match or beat buying. At the two higher rents, buying is clearly cheaper.</p>
<?php echo hwm_table( $hwm_c, 'examples' ); // phpcs:ignore ?>
<ul>
	<li><strong><?php echo $hwm_src( 'loup' ); // phpcs:ignore ?>:</strong> the rent is low, but you pay the plumber. We added $<?php echo $hwm_v( 'examples.loup.upfront' ); // phpcs:ignore ?> for that, our typical labor and permit cost in <?php echo $hwm_v( 'examples.loup.state' ); // phpcs:ignore ?>. The page does not name the fuel, so we compared it with an electric tank.</li>
	<li><strong><?php echo $hwm_src( 'butler' ); // phpcs:ignore ?>:</strong> the listed $<?php echo esc_html( number_format( (float) ( $hwm_p['butler']['listUsd'] ?? 0 ), 2 ) ); ?> comes with a $<?php echo esc_html( number_format( (float) ( $hwm_p['butler']['creditUsd'] ?? 0 ), 2 ) ); ?> credit for a required radio-controlled switch. It is for members only, runs on a <?php echo esc_html( (string) ( $hwm_p['butler']['leaseYears'] ?? '' ) ); ?>-year agreement, and is not offered for new homes or remodels.</li>
	<li><strong><?php echo $hwm_src( 'unitil' ); // phpcs:ignore ?>:</strong> this is a starting price, and the page does not say for which size. Your price may be higher.</li>
	<li><strong><?php echo $hwm_src( 'hubbell-gas' ); // phpcs:ignore ?>:</strong> a manufacturer that rents in Connecticut only. The total includes the <?php echo $hwm_v( 'ctTax' ); // phpcs:ignore ?>% state sales tax it lists.</li>
</ul>

<h2>What are you paying for when you rent?</h2>
<p>You pay for service as well as the tank, and service can be the larger part. One price list shows both: in its higher-priced zone, <?php echo $hwm_src( 'hubbell-electric' ); // phpcs:ignore ?> charges $<?php echo $hwm_v( 'servicePlan' ); // phpcs:ignore ?> a month for a service plan alone. Renting a 50-gallon electric tank with that service costs only $<?php echo $hwm_v( 'serviceGap' ); // phpcs:ignore ?> more.</p>
<p>So the real question is what the repair cover is worth to you. The calculator shows it: the "buying costs less" figure is how much you could spend on repairs and still come out even. A new tank also comes with a maker's warranty; our <?php echo hwm_link( 'water-heater-model-number-lookup', 'model number lookup' ); // phpcs:ignore ?> shows how long it runs.</p>

<h2>When does renting a water heater make sense?</h2>
<p>Renting can make sense when the rent is very low, when you will leave within a few years, or when you cannot pay for a new heater today. Check the exit terms first, because a cheap month is no help if leaving early is expensive.</p>
<div class="table-wrap" role="region" aria-label="Rent or buy by situation" tabindex="0">
<table>
	<caption>Rent or buy, by situation</caption>
	<thead><tr><th scope="col">Your situation</th><th scope="col">Usually better</th><th scope="col">Why</th></tr></thead>
	<tbody>
		<tr><th scope="row">You will stay past the break-even month</th><td>Buy</td><td>From then on, rent costs more than owning.</td></tr>
		<tr><th scope="row">You will move before it</th><td>Rent, if you can end it freely</td><td>You avoid the full price of a heater you would leave behind.</td></tr>
		<tr><th scope="row">Your utility or co-op charges very little</th><td>Rent</td><td>The rent may never pass the cost of buying.</td></tr>
		<tr><th scope="row">The tank has failed and cash is short</th><td>Compare both</td><td>Rent needs little up front. Ask installers about payment plans too, and compare totals.</td></tr>
		<tr><th scope="row">You want a heat pump water heater</th><td>Buy</td><td>The rentals we found are standard tanks, and a rebate may cut the purchase price.</td></tr>
	</tbody>
</table>
</div>

<h2>What should you check in a rental contract?</h2>
<p>Get these answers in writing before you sign. The public pages we read give prices, but they leave most of these terms to the contract itself.</p>
<ol>
	<li><strong>Length.</strong> Is it month to month, or a fixed term of several years?</li>
	<li><strong>Increases.</strong> Can the rent go up, how often, and is there a limit?</li>
	<li><strong>Leaving early.</strong> What do you pay to end it, and who removes the tank?</li>
	<li><strong>Buyout.</strong> Can you buy the heater, and how does the price fall as it ages?</li>
	<li><strong>Selling the house.</strong> Does the contract pass to the buyer, or must you pay it off?</li>
	<li><strong>What is covered.</strong> Parts, labor, night calls, leaks, code upgrades and a full replacement.</li>
</ol>

<h2>Common mistakes</h2>
<ul>
	<li><strong>Looking only at the monthly price.</strong> A $<?php echo $hwm_v( 'defaultRent' ); // phpcs:ignore ?> rent is $<?php echo $hwm_v( 'defaultRentTotal' ); // phpcs:ignore ?> after <?php echo $hwm_v( 'defaultYears' ); // phpcs:ignore ?> years, and you own nothing at the end.</li>
	<li><strong>Using Canadian prices.</strong> Renting is common in parts of Canada, so many search results quote Canadian dollars and Canadian contracts.</li>
	<li><strong>Forgetting a rented tank when buying a home.</strong> Ask the seller whether the water heater is rented before you close.</li>
	<li><strong>Paying rent on an old tank.</strong> If the heater is near the end of its life, ask for a new one. Our <?php echo hwm_link( 'water-heater-age-calculator', 'water heater age calculator' ); // phpcs:ignore ?> reads its age from the serial number.</li>
</ul>

<h2>When to call a pro</h2>
<p>Installing or removing a water heater is work for a licensed professional, rented or not: it involves gas or 240-volt power, and most places require a permit. If you rent, call the rental company first when something breaks, because an outside repair may not be covered.</p>

<h2>Limitations</h2>
<p>The result compares cash paid, not value over time. It leaves out energy, because the same heater uses the same energy whoever owns it, and repairs you would pay for as an owner. The purchase price is our estimate unless you type a quote. Rental prices change; confirm them with the provider.</p>
<?php
$faq = array(
	array(
		'q' => 'How much is water heater rental per month?',
		'a' => 'The U.S. programs we checked run from $' . hwm_value( $hwm_c, 'figures.lowRent' ) . ' to about $' . hwm_value( $hwm_c, 'figures.highRent' ) . ' a month before tax. A public power district is at the low end, but its customers pay for installation. A 75-gallon gas tank from a Connecticut manufacturer is at the high end, with service included.',
	),
	array(
		'q' => 'How long until renting costs more than buying?',
		'a' => 'At $' . hwm_value( $hwm_c, 'figures.defaultRent' ) . ' a month, rent passes the cost of buying a 50-gallon gas tank after ' . hwm_value( $hwm_c, 'figures.breakEven' ) . ', using our U.S. average installed price of $' . hwm_value( $hwm_c, 'figures.gas50' ) . '. A higher rent gets there sooner. Type your own price above to see your month.',
	),
	array(
		'q' => 'Can I rent a water heater anywhere in the US?',
		'a' => 'No. Rentals depend on your utility or a local program. The ones we found serve parts of Massachusetts, New Hampshire, Maine, Connecticut, Ohio and Nebraska, and there are others. Ask your gas or electric utility, or your cooperative, whether it rents or leases water heaters.',
	),
	array(
		'q' => 'What happens to a rented water heater when I sell my house?',
		'a' => 'It depends on the contract. The rental company still owns the tank, so the buyer may have to take over the contract, or you may have to end it or buy the tank. Read the transfer and buyout terms, and tell the buyer early that the heater is rented.',
	),
	array(
		'q' => 'Does water heater rental include repairs?',
		'a' => 'Usually. Unitil lists "no unexpected repair charges," Butler Rural Electric Cooperative says all service is free of charge, and Loup Power District says the fee covers repair or replacement. Ask whether labor, night calls and leaks are included, and whether a worn-out tank is replaced at no charge.',
	),
	array(
		'q' => 'Is renting to own the same as renting?',
		'a' => 'No. With a rental, the company keeps the heater. With rent-to-own or financing, you own it after the last payment. To compare them, add up every payment for each option and set the totals against a cash price. This calculator covers a plain rental.',
	),
	array(
		'q' => 'Why do so many results show Canadian prices?',
		'a' => 'Because several Canadian utilities and companies rent water heaters. For example, NB Power in New Brunswick lists electric tanks at $' . hwm_value( $hwm_c, 'figures.canada.low' ) . ' to $' . hwm_value( $hwm_c, 'figures.canada.high' ) . ' a month in Canadian dollars, before tax. Those programs are not open to U.S. homes.',
	),
);
$sources = array();
foreach ( array( 'unitil', 'loup', 'butler', 'hubbell-electric', 'hubbell-gas' ) as $hwm_id ) {
	$sources[] = array( 'publisher' => (string) $hwm_p[ $hwm_id ]['provider'], 'title' => 'Water heater rental prices: ' . (string) $hwm_p[ $hwm_id ]['item'], 'url' => (string) $hwm_p[ $hwm_id ]['sourceUrl'], 'accessed' => (string) $hwm_p[ $hwm_id ]['checked'] );
}
$sources[] = array( 'publisher' => 'NB Power', 'title' => 'Water heater sizes and prices (Canada)', 'url' => (string) hwm_raw( $hwm_r, 'canada.sourceUrl' ), 'accessed' => (string) hwm_raw( $hwm_r, 'canada.checked' ) );
$sources[] = array( 'publisher' => 'U.S. Department of Energy', 'title' => 'Consumer water heaters final rule (2024): installation cost basis and tank life', 'url' => (string) hwm_raw( 'installation-costs', 'references.doe-storage-2024.sourceUrl' ), 'accessed' => (string) hwm_raw( 'installation-costs', 'lastReviewed' ) );
$sources[] = array( 'publisher' => 'The Home Depot', 'title' => 'Water heater listing prices', 'url' => (string) hwm_raw( 'cost-ranges', 'meta.sourceUrl' ), 'accessed' => (string) hwm_raw( 'cost-ranges', 'lastReviewed' ) );
$sources[] = array( 'publisher' => 'U.S. Bureau of Economic Analysis', 'title' => 'Regional price parities by state', 'url' => (string) hwm_raw( 'regional-cost-index', 'meta.sourceUrl' ), 'accessed' => (string) hwm_raw( 'regional-cost-index', 'meta.sourceDate' ) );
