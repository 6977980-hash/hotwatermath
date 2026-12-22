<?php
/**
 * Inputs of a symptom diagnoser (relief valve leak diagnoser, reset trip checker; 2026-12-22): one select per question,
 * from data/computed/diagnosers.json (numbers in the labels already filled from data/safety.json), plus the client
 * data that assets/js/diagnoser.js reads. Field names are "<prefix>_<question>" so they never clash with another
 * calculator on the page.
 * Args: tool (diagnoser id in data/diagnosers.json), defaults (optional array question => value, overrides the data file).
 */
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}
$hwm_id  = (string) ( $args['tool'] ?? '' );
$hwm_cl  = (array) hwm_raw( 'computed/diagnosers', 'tools.' . $hwm_id . '.client' );
$hwm_def = array_merge( (array) hwm_raw( 'computed/diagnosers', 'tools.' . $hwm_id . '.defaults' ), (array) ( $args['defaults'] ?? array() ) );
$hwm_pre = (string) ( $hwm_cl['prefix'] ?? $hwm_id );
if ( ! $hwm_cl ) {
	return;
}
?>
<div class="field-grid field-grid--stack">
	<?php foreach ( (array) $hwm_cl['questions'] as $hwm_q ) : ?>
		<?php $hwm_name = $hwm_pre . '_' . $hwm_q['id']; ?>
		<div class="field">
			<label for="<?php echo esc_attr( $hwm_name ); ?>"><?php echo esc_html( (string) $hwm_q['label'] ); ?></label>
			<select id="<?php echo esc_attr( $hwm_name ); ?>" name="<?php echo esc_attr( $hwm_name ); ?>">
				<?php foreach ( (array) $hwm_q['options'] as $hwm_o ) : ?>
					<option value="<?php echo esc_attr( (string) $hwm_o['value'] ); ?>"<?php selected( (string) $hwm_o['value'], (string) ( $hwm_def[ $hwm_q['id'] ] ?? '' ) ); ?>><?php echo esc_html( (string) $hwm_o['label'] ); ?></option>
				<?php endforeach; ?>
			</select>
		</div>
	<?php endforeach; ?>
</div>
<script type="application/json" id="hwm-diag-<?php echo esc_attr( $hwm_id ); ?>"><?php echo wp_json_encode( $hwm_cl, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_HEX_TAG | JSON_HEX_AMP ); ?></script>
