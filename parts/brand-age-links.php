<?php
/**
 * "Decode another brand" table on the brand age pages (2026-12-22): each other brand page with a decoded example, from
 * data/computed/<slug>.json (examples: current, else the first). Gives every brand page a described link from all its siblings.
 * Args: current (slug of the page being shown, left out of the table).
 */
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}
$hwm_here = (string) ( $args['current'] ?? '' );
?>
<h2>Serial number examples from other brands</h2>
<p>Each maker puts the date in a different place, so match the brand on the rating plate before you decode. Each brand has its own page:</p>
<div class="table-wrap" role="region" aria-label="Serial number examples by brand" tabindex="0">
<table>
	<caption>One decoded serial per brand</caption>
	<thead>
		<tr><th scope="col">Brand page</th><th scope="col">Example serial</th><th scope="col">Built</th></tr>
	</thead>
	<tbody>
		<?php foreach ( (array) hwm_raw( 'brand-pages', 'brands' ) as $hwm_b ) : ?>
			<?php
			$hwm_slug = (string) $hwm_b['slug'];
			$hwm_ex   = (array) hwm_raw( 'computed/' . $hwm_slug, 'examples' );
			$hwm_e    = (array) ( $hwm_ex['current'] ?? reset( $hwm_ex ) );
			if ( $hwm_slug === $hwm_here || ! $hwm_e || ! hwm_can_open( hwm_page( $hwm_slug ) ) ) {
				continue;
			}
			?>
			<tr>
				<th scope="row"><?php echo hwm_link( $hwm_slug ); // phpcs:ignore -- escaped in helper. ?></th>
				<td><code><?php echo esc_html( (string) $hwm_e['serial'] ); ?></code></td>
				<td><?php echo esc_html( (string) $hwm_e['madeLabel'] ); ?></td>
			</tr>
		<?php endforeach; ?>
	</tbody>
</table>
</div>
<p class="table-source">Decoded with the same rules as each brand page, which lists its sources. Other brands: <?php echo hwm_link( 'water-heater-age-calculator', 'water heater age calculator' ); // phpcs:ignore ?>.</p>
