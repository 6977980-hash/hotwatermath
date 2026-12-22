<?php
/**
 * Inputs of the heating element ohm checker (2026-12-22) on /water-heater-element-replacement/.
 * Readings are taken with the power off and the wires removed (A. O. Smith, Bradford White); this tool only reads them.
 * Ratings and limits come from data/computed/water-heater-element-replacement.json.
 */
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}
$hwm_c   = 'computed/water-heater-element-replacement';
$hwm_def = (array) hwm_raw( $hwm_c, 'defaultInputs' );
?>
<div class="field-grid field-grid--stack">
	<div class="field">
		<label for="ec_watts">Element wattage (W) <span class="hint">From the data plate or the element.</span></label>
		<input id="ec_watts" name="ec_watts" type="text" inputmode="decimal" maxlength="5" value="<?php echo esc_attr( (string) ( $hwm_def['ec_watts'] ?? '' ) ); ?>" autocomplete="off">
	</div>
	<div class="field">
		<label for="ec_volts">Element voltage</label>
		<select id="ec_volts" name="ec_volts">
			<?php foreach ( array( '240', '208', '120' ) as $hwm_v ) : ?>
				<option value="<?php echo esc_attr( $hwm_v ); ?>"<?php selected( $hwm_v, (string) ( $hwm_def['ec_volts'] ?? '' ) ); ?>><?php echo esc_html( $hwm_v ); ?> V</option>
			<?php endforeach; ?>
		</select>
	</div>
	<div class="field">
		<label for="ec_ohms">Reading across the two terminals (ohms) <span class="hint">Power off, wires removed, element cold.</span></label>
		<input id="ec_ohms" name="ec_ohms" type="text" inputmode="decimal" maxlength="6" value="" placeholder="e.g. 12.6" autocomplete="off">
	</div>
	<div class="field">
		<label for="ec_ground">Reading from a terminal to the metal flange</label>
		<select id="ec_ground" name="ec_ground">
			<option value="untested"<?php selected( 'untested', (string) ( $hwm_def['ec_ground'] ?? '' ) ); ?>>Not tested</option>
			<option value="none">No reading (OL): good</option>
			<option value="reading">Some reading</option>
		</select>
	</div>
</div>
<label class="check"><input type="checkbox" name="ec_open" value="1"> The meter shows OL (no reading) across the terminals</label>
<?php
echo hwm_tool_data_script( 'hwm-element-data', $hwm_c ); // phpcs:ignore -- JSON encoded with JSON_HEX_TAG.
