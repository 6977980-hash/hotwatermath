# Tesseract.js 7.0.0 (self-hosted)

Used only by `assets/js/label-reader.js` (label photo reader), loaded after a visitor picks a photo.

- `tesseract.esm.min.js`, `worker.min.js`: tesseract.js 7.0.0 `dist/` (source-map comments removed).
- `tesseract-core-simd-lstm.wasm.js`, `tesseract-core-lstm.wasm.js`: tesseract.js-core 7.0.0 (LSTM-only builds, wasm embedded).
- `lang/eng.traineddata.gz`: @tesseract.js-data/eng 1.0.0, `4.0.0_best_int` (from tessdata, Apache-2.0).

All Apache-2.0: see `LICENSE-tesseract.js.md`, `LICENSE-Apache-2.0.txt`, `THIRD-PARTY-NOTICES.txt`.
To upgrade, add a new `tesseract-<version>/` folder and change the path in `label-reader.js` (the files carry no `?v=`).
