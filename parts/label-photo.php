<?php
/**
 * Label photo reader (2026-12-05): "Read the label from a photo" control inside a calculator form.
 * assets/js/label-reader.js reads the photo in the browser (self-hosted Tesseract.js, loaded only after a photo
 * is picked), shows what it read for the visitor to check, then fills the calculator. Nothing is uploaded.
 * The review fields have no name attribute, so the calculator never reads them directly.
 * Args: options (brand options: id, label), selected (brand id), other (array: slug, text) = link to the sister tool.
 * Data: data/label-reader.json → client (printed as #hwm-lr-data).
 */
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}
if ( ! empty( $GLOBALS['hwm_embed'] ) ) {
	return;
}
$hwm_lr_opts  = (array) ( $args['options'] ?? array() );
$hwm_lr_other = (array) ( $args['other'] ?? array() );
$hwm_lr_id    = 'lr-' . (string) ( $args['prefix'] ?? 'x' );
$hwm_lr_mb    = (string) hwm_value( 'label-reader', 'client.downloadMb' );
?>
<div class="label-reader" data-lr>
	<label class="btn btn--ghost label-reader__pick" for="<?php echo esc_attr( $hwm_lr_id ); ?>-file">
		<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>
		Read the label from a photo
	</label>
	<input id="<?php echo esc_attr( $hwm_lr_id ); ?>-file" class="visually-hidden" type="file" accept="image/*" data-lr-file>
	<p class="hint label-reader__note">Take it close up so the label fills the photo. It is read in your browser and never uploaded (the first use downloads about <?php echo esc_html( $hwm_lr_mb ); ?> MB). Shiny or worn labels can misread, so you check each value first.</p>
	<p class="label-reader__status" role="status" aria-live="polite" data-lr-status></p>
	<progress class="label-reader__progress" max="100" value="0" hidden data-lr-progress></progress>
	<div class="label-reader__review" hidden data-lr-review>
		<img data-lr-img alt="Your photo of the rating label" width="640" height="480">
		<ul class="label-reader__notes" data-lr-notes></ul>
		<div class="field">
			<label for="<?php echo esc_attr( $hwm_lr_id ); ?>-brand">Brand we read</label>
			<select id="<?php echo esc_attr( $hwm_lr_id ); ?>-brand" data-lr-brand>
				<?php foreach ( $hwm_lr_opts as $hwm_o ) : ?>
					<option value="<?php echo esc_attr( (string) $hwm_o['id'] ); ?>"<?php selected( (string) $hwm_o['id'], (string) ( $args['selected'] ?? '' ) ); ?>><?php echo esc_html( (string) $hwm_o['label'] ); ?></option>
				<?php endforeach; ?>
			</select>
		</div>
		<div class="field">
			<label for="<?php echo esc_attr( $hwm_lr_id ); ?>-model">Model number we read</label>
			<input id="<?php echo esc_attr( $hwm_lr_id ); ?>-model" type="text" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="30" data-lr-model>
		</div>
		<div class="field">
			<label for="<?php echo esc_attr( $hwm_lr_id ); ?>-serial">Serial number we read</label>
			<input id="<?php echo esc_attr( $hwm_lr_id ); ?>-serial" type="text" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="24" data-lr-serial>
		</div>
		<p class="hint" hidden data-lr-extras></p>
		<div class="btn-row">
			<button type="button" class="btn" data-lr-apply>Use these values</button>
			<button type="button" class="btn btn--ghost" data-lr-cancel>Cancel</button>
		</div>
		<p class="label-reader__links">
			<a href="<?php echo esc_url( hwm_url( 'water-heater-recall-lookup' ) ); ?>" data-lr-recall>Check this heater for recalls</a>
			<?php if ( ! empty( $hwm_lr_other['slug'] ) ) : ?>
				· <a href="<?php echo esc_url( hwm_url( (string) $hwm_lr_other['slug'] ) ); ?>" data-lr-other><?php echo esc_html( (string) $hwm_lr_other['text'] ); ?></a>
			<?php endif; ?>
		</p>
	</div>
</div>
<?php
// Model number rules (data/model-formats.json) let the reader fix O/0-type misreads in a model number on every page.
$hwm_lr_data = (array) hwm_raw( 'label-reader', 'client' );
$hwm_lr_mr   = array( 'brandMap' => (array) hwm_raw( 'model-formats', 'brandMap' ), 'brands' => array() );
foreach ( (array) hwm_raw( 'model-formats', 'brands' ) as $hwm_k => $hwm_b ) {
	$hwm_lr_mr['brands'][ $hwm_k ] = array( 'patterns' => array_map( static fn( $x ) => array( 'id' => $x['id'], 'regex' => $x['regex'], 'fields' => array() ), (array) ( $hwm_b['patterns'] ?? array() ) ) );
}
$hwm_lr_data['modelRules'] = $hwm_lr_mr;
?>
<script type="application/json" id="hwm-lr-data"><?php echo wp_json_encode( $hwm_lr_data, JSON_UNESCAPED_SLASHES | JSON_HEX_TAG | JSON_HEX_AMP ); ?></script>
