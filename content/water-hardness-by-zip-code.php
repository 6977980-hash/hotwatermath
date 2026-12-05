<?php
/**
 * /water-hardness-by-zip-code/ (ZIP water map, 2026-12-05): ZIP → county USGS hardness + incoming water temperature,
 * and what both mean for a water heater. Linkable data asset: state table + tile map, big-city table, county CSV.
 * Math: assets/js/formulas.js (pickHardness, hardnessGpg, hardnessAdvice, tanklessSizing) via assets/js/water-map.js.
 * Data: data/water-map.json (USGS, NOAA), data/zip-county.json (Census), data/water-hardness.json →
 * data/computed/water-hardness-by-zip-code.json and data/computed/water-map/<digit>.json (fetched per ZIP).
 */
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}
$hwm_c   = 'computed/water-hardness-by-zip-code';
$hwm_f   = (array) hwm_raw( $hwm_c, 'figures' );
$hwm_n   = (array) ( $hwm_f['nat'] ?? array() );
$hwm_a   = (array) ( $hwm_f['exA'] ?? array() );
$hwm_b   = (array) ( $hwm_f['exB'] ?? array() );
$hwm_v   = static fn( string $path ): string => esc_html( (string) hwm_value( $hwm_c, 'figures.' . $path ) );
$hwm_wh  = 'water-hardness';
$hwm_ref = (array) hwm_raw( $hwm_wh, 'references' );
$hwm_ms  = (array) hwm_raw( 'maintenance', 'references' );
$hwm_wm  = (array) hwm_raw( 'water-map', 'meta.references' );
$hwm_ext = static fn( string $url, string $text ): string => '<a href="' . esc_url( $url ) . '" rel="noopener">' . esc_html( $text ) . '</a>';
$hwm_cls = (array) ( $hwm_f['classes'] ?? array() );
$hwm_year = substr( (string) hwm_raw( 'water-map', 'meta.sourceDate' ), 0, 4 );

/* Client data + the per-digit lookup file URLs (versioned by hwm_asset so a deploy never serves a stale file). */
$hwm_client          = (array) hwm_raw( $hwm_c, 'client' );
$hwm_client['files'] = hwm_zip_files();
$hwm_client['tanklessUrl'] = hwm_url( 'tankless-water-heater-size-calculator' );

/* ---------- calculator inputs ---------- */
ob_start();
?>
<div class="field-grid field-grid--stack">
	<div class="field">
		<label for="wm-zip">Your ZIP code</label>
		<input id="wm-zip" name="zip" type="text" inputmode="numeric" data-text autocomplete="postal-code" maxlength="5" pattern="[0-9]{5}" placeholder="e.g. 85004" value="">
	</div>
	<div class="field">
		<label for="wm-my">Know your hardness? <span class="hint">Optional: from your water report or a test strip. It replaces the USGS value.</span></label>
		<input id="wm-my" name="myHardness" type="text" inputmode="decimal" value="">
	</div>
	<div class="field">
		<label for="wm-unit">Unit of your number</label>
		<select id="wm-unit" name="myUnit">
			<option value="mgL">mg/L or ppm (as CaCO3)</option>
			<option value="gpg">grains per gallon (gpg)</option>
		</select>
	</div>
</div>
<p class="hint">Next: <a data-tankless-link href="<?php echo esc_url( hwm_url( 'tankless-water-heater-size-calculator' ) ); ?>">size a tankless heater for your incoming water temperature</a>.</p>
<script type="application/json" id="hwm-wm-data"><?php echo wp_json_encode( $hwm_client, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_HEX_TAG | JSON_HEX_AMP ); ?></script>
<?php
$calculator_inputs = (string) ob_get_clean();

$next_steps = array(
	array( 'slug' => 'water-heater-maintenance-schedule', 'text' => 'Water heater maintenance schedule', 'why' => 'flush and anode dates, set for hard water' ),
	array( 'slug' => 'tankless-water-heater-size-calculator', 'text' => 'Tankless size calculator', 'why' => 'uses your ZIP\'s winter water temperature' ),
	array( 'slug' => 'how-to-flush-a-water-heater', 'text' => 'How to flush a water heater', 'why' => 'the steps, from the maker\'s manual' ),
);
$related = array( 'water-heater-maintenance-schedule', 'tankless-water-heater-size-calculator', 'water-heater-anode-rod', 'data' );

$hwm_csv_c = hwm_origin() . '/data/water-hardness-by-county.csv';
$hwm_csv_s = hwm_origin() . '/data/water-hardness-by-state.csv';
$hwm_cite  = hwm_site( 'brand' ) . ' (' . $hwm_year . '). Water hardness and incoming water temperature by ZIP code, from USGS and NOAA data. ' . hwm_url( 'water-hardness-by-zip-code' );
?>
<p class="notice"><strong>Where the numbers come from.</strong> Hardness is measured, not modeled: <?php echo $hwm_v( 'nat.samples' ); // phpcs:ignore ?> U.S. Geological Survey samples from <?php echo $hwm_v( 'nat.sites' ); // phpcs:ignore ?> wells, springs, rivers and lakes since <?php echo $hwm_v( 'nat.startYear' ); // phpcs:ignore ?>, read from the federal Water Quality Portal. Incoming water temperature is estimated from NOAA's <?php echo $hwm_v( 'nat.normals' ); // phpcs:ignore ?> county air temperatures with the correlation DOE's EnergyPlus software uses. Every step, and the checks against USGS and the tankless makers' manuals, is on <a href="<?php echo esc_url( hwm_url( 'methodology' ) . '#water-hardness-by-zip-code' ); ?>">our methodology page</a>.</p>

<h2>How hard is the water in your state?</h2>
<p><?php echo $hwm_v( 'hardest.name' ); // phpcs:ignore ?> has the hardest water in the USGS samples, a median of <?php echo $hwm_v( 'hardest.mgL' ); // phpcs:ignore ?> mg/L (<?php echo $hwm_v( 'hardest.gpg' ); // phpcs:ignore ?> grains per gallon), and <?php echo $hwm_v( 'softest.name' ); // phpcs:ignore ?> the softest at <?php echo $hwm_v( 'softest.mgL' ); // phpcs:ignore ?> mg/L. The map shows the pattern: the hardest water runs through the Plains and the Midwest, and the softest is in the Southeast and New England.</p>
<figure class="chart-figure" aria-labelledby="wm-map-cap">
	<svg viewBox="0 0 616 500" role="img" aria-labelledby="wm-map-title wm-map-desc" class="hardness-map">
		<title id="wm-map-title">Water hardness by state: median of USGS samples</title>
		<desc id="wm-map-desc">Each square is a state, colored by its USGS hardness class. The full numbers are in the table below.</desc>
		<?php foreach ( (array) hwm_raw( $hwm_c, 'tiles' ) as $hwm_t ) : ?>
			<?php $hwm_x = (int) $hwm_t['x'] * 56; $hwm_y = (int) $hwm_t['y'] * 56; ?>
			<g class="hm-<?php echo esc_attr( (string) $hwm_t['cls'] ); ?>">
				<title><?php echo esc_html( $hwm_t['name'] . ': ' . $hwm_t['mgL'] . ' mg/L, ' . strtolower( (string) $hwm_t['label'] ) ); ?></title>
				<rect x="<?php echo esc_attr( (string) $hwm_x ); ?>" y="<?php echo esc_attr( (string) $hwm_y ); ?>" width="52" height="52" rx="4"></rect>
				<text x="<?php echo esc_attr( (string) ( $hwm_x + 26 ) ); ?>" y="<?php echo esc_attr( (string) ( $hwm_y + 23 ) ); ?>" class="hm-code"><?php echo esc_html( (string) $hwm_t['code'] ); ?></text>
				<text x="<?php echo esc_attr( (string) ( $hwm_x + 26 ) ); ?>" y="<?php echo esc_attr( (string) ( $hwm_y + 41 ) ); ?>" class="hm-val"><?php echo esc_html( (string) $hwm_t['mgL'] ); ?></text>
			</g>
		<?php endforeach; ?>
		<?php foreach ( $hwm_cls as $hwm_i => $hwm_k ) : ?>
			<g class="hm-<?php echo esc_attr( (string) $hwm_k['id'] ); ?>">
				<rect x="<?php echo esc_attr( (string) ( $hwm_i * 154 ) ); ?>" y="462" width="18" height="18" rx="3"></rect>
			</g>
			<text x="<?php echo esc_attr( (string) ( $hwm_i * 154 + 24 ) ); ?>" y="476" class="hm-legend"><?php echo esc_html( $hwm_k['label'] . ' ' . ( ! isset( $hwm_k['to'] ) ? $hwm_k['from'] . '+' : $hwm_k['from'] . '–' . $hwm_k['to'] ) ); ?></text>
		<?php endforeach; ?>
	</svg>
	<figcaption id="wm-map-cap">Median hardness in mg/L as calcium carbonate, by state. Source: USGS samples since <?php echo $hwm_v( 'nat.startYear' ); // phpcs:ignore ?> (Water Quality Portal), USGS classes. Hot Water Math, CC BY 4.0.</figcaption>
</figure>
<details class="disclosure">
	<summary>Hardness and incoming water temperature for all 50 states and DC</summary>
	<?php echo hwm_table( $hwm_c, 'states' ); // phpcs:ignore -- escaped in the helper. ?>
</details>
<p>The five hardest states are <?php echo esc_html( implode( ', ', (array) ( $hwm_f['hardTop'] ?? array() ) ) ); ?>. The five softest are <?php echo esc_html( implode( ', ', (array) ( $hwm_f['softTop'] ?? array() ) ) ); ?>. A state median hides a lot, because county medians within one state often differ widely, which is why the tool above works by county.</p>

<h2>What does hard water do to a water heater?</h2>
<p>It leaves scale. USGS puts it plainly: "<?php echo esc_html( (string) hwm_raw( $hwm_wh, 'scaleQuote' ) ); ?>" In a tank the scale settles as sediment on the bottom; in a tankless unit it coats the narrow heat exchanger, which cuts flow and can trip an error code.</p>
<p>The fix is maintenance on a schedule that matches your water. A. O. Smith says to flush a tank at least once a year, and twice a year "if you have hard water". Rinnai and Rheem list <?php echo $hwm_v( 'tanklessMax' ); // phpcs:ignore ?> mg/L (<?php echo $hwm_v( 'tanklessMaxGpg' ); // phpcs:ignore ?> gpg) as the most hardness their tankless units are built for; Rinnai's manual says "hard water must be treated to prevent scale build-up or damage to the heat exchanger", and Rheem's warranty excludes damage from water outside its chart.</p>
<?php echo hwm_table( $hwm_c, 'classes' ); // phpcs:ignore ?>
<p>Of the <?php echo $hwm_v( 'nat.ownCounties' ); // phpcs:ignore ?> counties with at least <?php echo $hwm_v( 'nat.minSites' ); // phpcs:ignore ?> USGS sampling sites, <?php echo $hwm_v( 'hardOrVeryHardPct' ); // phpcs:ignore ?>% have hard or very hard water, and <?php echo $hwm_v( 'overMax' ); // phpcs:ignore ?> (<?php echo $hwm_v( 'overMaxPct' ); // phpcs:ignore ?>%) are above the tankless makers' <?php echo $hwm_v( 'tanklessMax' ); // phpcs:ignore ?> mg/L limit. If you are shopping for a tankless heater in one of those counties, budget for a softener or a scale-prevention cartridge.</p>
<dl>
	<dt>Water hardness</dt>
	<dd>The amount of dissolved calcium and magnesium in water, reported as the equivalent weight of calcium carbonate (CaCO3).</dd>
	<dt>mg/L and ppm</dt>
	<dd>Milligrams per liter. For water, one mg/L is the same as one part per million (ppm).</dd>
	<dt>Grains per gallon (gpg)</dt>
	<dd>The unit softener makers and test strips often use. NIST's conversion: 1 gpg = <?php echo $hwm_v( 'mgLPerGpg' ); // phpcs:ignore ?> mg/L.</dd>
	<dt>Incoming (mains) water temperature</dt>
	<dd>The temperature of the cold water entering your home. It follows the climate with a lag of about a month and is coldest in late winter.</dd>
</dl>

<h2>How cold is the incoming water where you live?</h2>
<p>From about <?php echo $hwm_v( 'coldCounty.f' ); // phpcs:ignore ?> °F in <?php echo $hwm_v( 'coldCounty.name' ); // phpcs:ignore ?> to about <?php echo $hwm_v( 'warmCounty.f' ); // phpcs:ignore ?> °F in <?php echo $hwm_v( 'warmCounty.name' ); // phpcs:ignore ?> in the coldest month. That number sets how hard your water heater works: every degree colder is a degree more it has to add.</p>
<p>No agency measures tap water temperature county by county. We estimate it from NOAA's <?php echo $hwm_v( 'nat.normals' ); // phpcs:ignore ?> county air temperature normals with the Christensen–Burch correlation that DOE's EnergyPlus building software uses for water mains: the yearly average water temperature runs a few degrees above the air, and the swing over the year is smaller than the air's. If you can measure yours, run the kitchen cold tap for a minute in February and read it with a thermometer.</p>
<p>For a tankless heater the coldest month is the one that matters. With water at <?php echo $hwm_v( 'setpoint' ); // phpcs:ignore ?> °F out and <?php echo esc_html( (string) ( $hwm_a['cold'] ?? '' ) ); ?> °F in, a unit in Phoenix adds <?php echo esc_html( (string) ( $hwm_a['rise'] ?? '' ) ); ?> °F; in Seattle, with <?php echo esc_html( (string) ( $hwm_b['cold'] ?? '' ) ); ?> °F water, it adds <?php echo esc_html( (string) ( $hwm_b['rise'] ?? '' ) ); ?> °F, so the same unit delivers less hot water. Our <?php echo hwm_link( 'tankless-water-heater-size-calculator', 'tankless size calculator' ); // phpcs:ignore ?> now takes your ZIP and fills in this temperature for you.</p>

<h2>Water hardness in the 10 largest U.S. cities</h2>
<p>Most big cities sit on hard or very hard source water. The table shows the USGS median for the county around each city's downtown ZIP, the winter water temperature, and what that means for a water heater. It is the water in the ground and the rivers, not each utility's treated tap water, which can be softer or harder.</p>
<?php echo hwm_table( $hwm_c, 'cities' ); // phpcs:ignore ?>

<h2>Worked example: Phoenix vs Seattle</h2>
<p>Two downtown ZIPs, two very different water heaters.</p>
<ol>
	<li><strong>Phoenix, ZIP <?php echo esc_html( (string) ( $hwm_a['zip'] ?? '' ) ); ?> (<?php echo esc_html( (string) ( $hwm_a['county'] ?? '' ) ); ?>):</strong> the median of <?php echo esc_html( (string) ( $hwm_a['sites'] ?? '' ) ); ?> USGS sites is <?php echo esc_html( (string) ( $hwm_a['mgL'] ?? '' ) ); ?> mg/L, or <?php echo esc_html( (string) ( $hwm_a['gpg'] ?? '' ) ); ?> gpg: <?php echo esc_html( (string) ( $hwm_a['cls'] ?? '' ) ); ?>. Wells there measure <?php echo esc_html( (string) ( $hwm_a['gw'] ?? '' ) ); ?> mg/L and rivers and lakes <?php echo esc_html( (string) ( $hwm_a['sw'] ?? '' ) ); ?> mg/L. A tank should be flushed every <?php echo esc_html( (string) ( $hwm_a['flush'] ?? '' ) ); ?> months<?php echo ! empty( $hwm_a['over'] ) ? ', and a tankless unit needs a softener or scale treatment to stay inside the makers\' limit' : ''; ?>. Winter water is about <?php echo esc_html( (string) ( $hwm_a['cold'] ?? '' ) ); ?> °F, so two showers at once need about <?php echo esc_html( (string) ( $hwm_a['gas'] ?? '' ) ); ?> BTU/h of gas or <?php echo esc_html( (string) ( $hwm_a['kw'] ?? '' ) ); ?> kW electric.</li>
	<li><strong>Seattle, ZIP <?php echo esc_html( (string) ( $hwm_b['zip'] ?? '' ) ); ?> (<?php echo esc_html( (string) ( $hwm_b['county'] ?? '' ) ); ?>):</strong> <?php echo esc_html( (string) ( $hwm_b['mgL'] ?? '' ) ); ?> mg/L from <?php echo esc_html( (string) ( $hwm_b['sites'] ?? '' ) ); ?> sites, or <?php echo esc_html( (string) ( $hwm_b['gpg'] ?? '' ) ); ?> gpg: <?php echo esc_html( (string) ( $hwm_b['cls'] ?? '' ) ); ?>. A yearly flush is enough (every <?php echo esc_html( (string) ( $hwm_b['flush'] ?? '' ) ); ?> months)<?php echo empty( $hwm_b['over'] ) ? ', and a tankless unit is well inside the makers\' limit' : ''; ?>. But winter water is only about <?php echo esc_html( (string) ( $hwm_b['cold'] ?? '' ) ); ?> °F, so the same two showers need about <?php echo esc_html( (string) ( $hwm_b['gas'] ?? '' ) ); ?> BTU/h or <?php echo esc_html( (string) ( $hwm_b['kw'] ?? '' ) ); ?> kW.</li>
</ol>
<p>So Phoenix needs more maintenance and water treatment, and Seattle needs a bigger tankless unit. Type either ZIP in the tool above to see the full breakdown.</p>

<h2>Why your tap water can differ from these numbers</h2>
<p>These are measurements of the water in your county's wells, springs, rivers and lakes. If you have a private well, they are a good guide. If you are on city water, your utility may soften it, blend sources, or draw from a reservoir far away, so your tap can be softer or harder than the county median.</p>
<p>Your utility's annual water quality report usually lists hardness. EPA requires community water systems to send that report, the Consumer Confidence Report, every year by <?php echo $hwm_v( 'ccrDeadline' ); // phpcs:ignore ?>; you can also find it through <?php echo $hwm_ext( (string) ( $hwm_ref['epa-ccr']['sourceUrl'] ?? '' ), 'EPA\'s consumer page' ); // phpcs:ignore ?>. Type its number in the "Know your hardness?" box and the tool uses it instead. A home softener changes the picture again: softened water has almost no hardness, but GE notes it makes the anode rod wear faster.</p>

<h2>Download the data and cite it</h2>
<p>Both tables are free under CC BY 4.0: one row per state, and one row per county (<?php echo $hwm_v( 'nat.counties' ); // phpcs:ignore ?> counties) with the county median, the number of sites and samples, groundwater and surface water medians, the first and last sample year, and the incoming water temperature. Reporters, utilities and plumbers are welcome to use them.</p>
<p><a class="btn btn--ghost" href="<?php echo esc_url( $hwm_csv_s ); ?>" download>State CSV</a> <a class="btn btn--ghost" href="<?php echo esc_url( $hwm_csv_c ); ?>" download>County CSV</a></p>
<div class="cite-box">
	<p class="cite-box__label">Cite this</p>
	<textarea readonly rows="3" aria-label="Citation"><?php echo esc_textarea( $hwm_cite ); ?></textarea>
</div>

<h2>Common mistakes</h2>
<ul>
	<li><strong>Mixing up units.</strong> A test strip in grains per gallon and a utility report in mg/L can describe the same water. Multiply grains by <?php echo $hwm_v( 'mgLPerGpg' ); // phpcs:ignore ?> to get mg/L.</li>
	<li><strong>Using a yearly average for tankless sizing.</strong> Size for the coldest month's water, or the unit will fall short in winter.</li>
	<li><strong>Skipping the flush because the water is softened.</strong> Sediment still settles, and softened water uses up the anode faster.</li>
	<li><strong>Treating a county median as your well's number.</strong> Two wells a mile apart can differ. A lab or test-strip result for your own well wins.</li>
</ul>

<h2>When to call a pro</h2>
<p>Call a licensed plumber when a tank's drain valve is clogged with scale and will not drain, when a tankless unit shows a scale or flow error after descaling, or to fit a softener or scale-prevention system ahead of a tankless heater. A water treatment specialist or a certified lab can test a private well properly. Any work on gas lines or wiring is a job for a licensed professional.</p>

<h2>Limitations</h2>
<p>USGS samples where it studies water, not evenly across the country, so a county median rests on the sites that happen to be there; we show the number of sites and fall back to the state median when a county has fewer than <?php echo $hwm_v( 'nat.minSites' ); // phpcs:ignore ?>. Only USGS samples are used, so state agency data is not included. Samples span <?php echo $hwm_v( 'nat.startYear' ); // phpcs:ignore ?> to <?php echo esc_html( $hwm_year ); ?> and are not weighted by population. ZIP areas are Census ZIP Code Tabulation Areas: a ZIP that crosses a county line is placed in the county that holds most of its land. Incoming water temperature is an estimate from air temperature; homes on deep wells see steadier temperatures, and long runs of buried pipe in cities can differ. In interior Alaska the correlation gives water below freezing, so those boroughs show the state estimate instead.</p>
<?php
$faq     = array(
	array(
		'q' => 'How do I find the water hardness for my ZIP code?',
		'a' => 'Type your ZIP in the tool above. It shows the median hardness USGS measured in your county since ' . $hwm_n['startYear'] . ', in mg/L and grains per gallon, with the USGS class. For city water, your utility\'s yearly water quality report gives the hardness at your tap.',
	),
	array(
		'q' => 'What is considered hard water?',
		'a' => 'USGS calls 0 to 60 mg/L soft, 61 to 120 moderately hard, 121 to 180 hard and more than 180 very hard, all as calcium carbonate. In grains per gallon, hard starts at about ' . ( $hwm_cls[2]['gpgFrom'] ?? '' ) . ' gpg and very hard at about ' . ( $hwm_cls[3]['gpgFrom'] ?? '' ) . ' gpg.',
	),
	array(
		'q' => 'How often should I flush my water heater with hard water?',
		'a' => 'Twice a year, every ' . $hwm_f['flushHardMonths'] . ' months, according to A. O. Smith\'s maintenance checklist; once a year otherwise. A tankless unit should be descaled at least once a year, and more often on very hard water. Our maintenance schedule turns this into dates.',
	),
	array(
		'q' => 'How hard is too hard for a tankless water heater?',
		'a' => 'Rinnai and Rheem list ' . $hwm_f['tanklessMax'] . ' mg/L (about ' . $hwm_f['tanklessMaxGpg'] . ' grains per gallon) as the maximum. Above that, Rinnai says the water must be treated, and Rheem\'s warranty does not cover damage from water outside its chart. A softener or a scale-prevention cartridge keeps the unit inside the limit.',
	),
	array(
		'q' => 'What is the groundwater temperature in my area?',
		'a' => 'Type your ZIP above to see the estimated incoming water temperature for your county, for the year on average and for the coldest month. Across the U.S. it ranges from about ' . $hwm_f['coldCounty']['f'] . ' °F to ' . $hwm_f['warmCounty']['f'] . ' °F in the coldest month. In metric, 50 °F is 10 °C.',
	),
	array(
		'q' => 'Does hard water shorten a water heater\'s life?',
		'a' => 'It can. USGS says the scale hard water leaves "can reduce the life of equipment" and lowers the efficiency of electric water heaters. Regular flushing removes the sediment in a tank, and descaling clears a tankless heat exchanger; both slow the damage.',
	),
	array(
		'q' => 'Can I use this data in my article?',
		'a' => 'Yes. The state and county tables are free CSV downloads under CC BY 4.0: credit ' . hwm_site( 'brand' ) . ' with a link. The underlying USGS, NOAA and Census data is public domain; the license covers how we combined and computed it.',
	),
);
$sources = array(
	array( 'publisher' => 'U.S. Geological Survey, EPA and NWQMC', 'title' => 'Water Quality Portal: USGS hardness samples (parameter 00900)', 'url' => (string) ( $hwm_wm['wqp']['url'] ?? '' ), 'accessed' => (string) ( $hwm_wm['wqp']['checked'] ?? '' ) ),
	array( 'publisher' => 'U.S. Geological Survey', 'title' => 'Hardness of Water (Water Science School)', 'url' => (string) ( $hwm_ref['usgs-hardness']['sourceUrl'] ?? '' ), 'accessed' => (string) ( $hwm_ref['usgs-hardness']['checked'] ?? '' ) ),
	array( 'publisher' => 'NOAA National Centers for Environmental Information', 'title' => 'nClimDiv county average temperature, 1991–2020', 'url' => (string) ( $hwm_wm['climdiv']['readme'] ?? '' ), 'accessed' => (string) ( $hwm_wm['climdiv']['checked'] ?? '' ) ),
	array( 'publisher' => 'U.S. DOE EnergyPlus Engineering Reference', 'title' => 'Water mains temperatures (Christensen–Burch correlation)', 'url' => (string) hwm_raw( 'groundwater-temp-by-state', 'correlation.sourceUrl' ), 'accessed' => '2026-11-13' ),
	array( 'publisher' => 'U.S. Census Bureau', 'title' => '2020 ZIP Code Tabulation Area to County relationship file', 'url' => (string) ( $hwm_wm['zcta']['url'] ?? '' ), 'accessed' => (string) ( $hwm_wm['zcta']['checked'] ?? '' ) ),
	array( 'publisher' => 'Rinnai', 'title' => (string) ( $hwm_ref['rinnai-n-series']['title'] ?? '' ), 'url' => (string) ( $hwm_ref['rinnai-n-series']['sourceUrl'] ?? '' ), 'accessed' => (string) ( $hwm_ref['rinnai-n-series']['checked'] ?? '' ) ),
	array( 'publisher' => 'Rheem', 'title' => (string) ( $hwm_ref['rheem-eagle']['title'] ?? '' ), 'url' => (string) ( $hwm_ref['rheem-eagle']['sourceUrl'] ?? '' ), 'accessed' => (string) ( $hwm_ref['rheem-eagle']['checked'] ?? '' ) ),
	array( 'publisher' => 'A. O. Smith', 'title' => (string) ( $hwm_ms['aos-checklist']['title'] ?? '' ), 'url' => (string) ( $hwm_ms['aos-checklist']['sourceUrl'] ?? '' ), 'accessed' => (string) ( $hwm_ms['aos-checklist']['checked'] ?? '' ) ),
	array( 'publisher' => 'NIST', 'title' => (string) ( $hwm_ref['nist-811']['title'] ?? '' ), 'url' => (string) ( $hwm_ref['nist-811']['sourceUrl'] ?? '' ), 'accessed' => (string) ( $hwm_ref['nist-811']['checked'] ?? '' ) ),
	array( 'publisher' => 'U.S. EPA', 'title' => (string) ( $hwm_ref['epa-ccr']['title'] ?? '' ), 'url' => (string) ( $hwm_ref['epa-ccr']['sourceUrl'] ?? '' ), 'accessed' => (string) ( $hwm_ref['epa-ccr']['checked'] ?? '' ) ),
	array( 'publisher' => 'U.S. Census Bureau', 'title' => 'City and town population totals, Vintage 2024 (largest cities)', 'url' => 'https://www2.census.gov/programs-surveys/popest/datasets/2020-2024/cities/totals/sub-est2024.csv', 'accessed' => '2026-12-05' ),
);
