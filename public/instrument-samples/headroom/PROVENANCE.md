# Headroom Piano

Piano recordings by **Bengt Nilsson**, with the original SFZ mapping by **kinwie**, from [BengtNilsson.HeadroomPiano](https://github.com/sfzinstruments/BengtNilsson.HeadroomPiano/tree/2a7df3f7252227a3484202c1d61bc1bfe352a971). The recordings are licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). See [LICENSE.txt](LICENSE.txt).

For Pluie de touches, we mixed the level 3 close and Decca recordings (80/20), trimmed the lead-in, set peak levels and faded the tails. Each filename is the MIDI root pitch. The rich bank spans F♯2–D♯6 in minor thirds, with stereo lossless FLAC and 9.5 seconds of decay. The light bank uses every other root, with the original short 32 kHz mono MP3s. Nearby notes transpose the closest root. The browser loads one bank when an audible round starts and can synthesize notes while recordings are unavailable.


## Held notes

The 16 original rich roots were each above the −40 dB threshold at 8 seconds. We kept their first eight seconds sample-for-sample, then used a 1.5-second linear fade. Every note measured at least 45.51 dB below its attack by the 9.5-second endpoint on both meters. The eight light MP3s already run for about 3.4 seconds and total 223,840 bytes.

The table compares 0–0.25 s of each channel to the quarter second before the listed endpoint, at the original sample pitch. It reports the larger remaining level of the two relative channel measurements, in dB. The source measurement is from the original rich bank, and the shipped endpoint is measured after decoding the new FLAC. Reproduce with `node scripts/music/piano-tails.mjs <original-rich-dir> <output-dir>`.

| MIDI root | Original RMS Δ at 8 s (dB) | Original peak Δ at 8 s (dB) | Shipped length (s) | Shipped RMS Δ at end (dB) | Shipped peak Δ at end (dB) | Bytes before | Bytes after |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 42 | -30.31 | -29.48 | 9.50 | -52.36 | -48.61 | 673228 | 481850 |
| 45 | -27.65 | -29.01 | 9.50 | -49.24 | -45.51 | 694249 | 497198 |
| 48 | -29.19 | -30.31 | 9.50 | -52.51 | -49.30 | 702492 | 503064 |
| 51 | -30.78 | -30.61 | 9.50 | -51.74 | -50.18 | 740641 | 525678 |
| 54 | -30.36 | -33.31 | 9.50 | -50.94 | -52.40 | 697278 | 498887 |
| 57 | -39.77 | -37.42 | 9.50 | -60.28 | -56.20 | 655559 | 466489 |
| 60 | -35.44 | -34.72 | 9.50 | -55.58 | -53.85 | 661378 | 470253 |
| 63 | -38.72 | -38.23 | 9.50 | -58.61 | -57.24 | 669374 | 473757 |
| 66 | -31.59 | -33.68 | 9.50 | -55.97 | -54.85 | 602575 | 426863 |
| 69 | -30.36 | -34.70 | 9.50 | -52.17 | -53.79 | 642852 | 460093 |
| 72 | -33.49 | -36.04 | 9.50 | -56.27 | -53.18 | 569522 | 405605 |
| 75 | -32.54 | -35.37 | 9.50 | -54.34 | -59.75 | 627229 | 442143 |
| 78 | -33.85 | -35.21 | 9.50 | -58.22 | -59.21 | 725362 | 511067 |
| 81 | -30.88 | -36.29 | 9.50 | -52.88 | -56.42 | 664038 | 509057 |
| 84 | -26.16 | -33.29 | 9.50 | -49.78 | -53.29 | 583329 | 446069 |
| 87 | -36.53 | -40.67 | 9.50 | -57.55 | -58.87 | 565603 | 432517 |

Rich bank: 10474709 → 7550590 bytes, saved 2924119 bytes.

For an asset-only archive comparison, the original rich bank compressed to 10,158,019 bytes as tar.gz. The new rich bank and the entire music directory compressed to 9,828,780 bytes together, a reduction of 329,239 bytes. Applied to the brief’s 29.93 MiB release baseline, that estimates 29.62 MiB against the 30.4 MiB release check. This comparison excludes changes to compiled code and release metadata.

## Sample rate

Since 0.2.202 the 16 rich roots are stored at 32 kHz instead of 44.1 kHz, the rate that the light bank always had, still as 16-bit stereo FLAC. Above 15 kHz the three roots measured (42, 60 and 87) peaked at −57.4 dBFS or lower. Length and start are unchanged. Converted back to 44.1 kHz, every root differs from its earlier file by at most −51.0 dB RMS relative to the note.

Conversion: `ffmpeg -i <root>.flac -af aresample=32000:resampler=soxr:precision=28:dither_method=triangular -sample_fmt s16 -c:a flac -compression_level 12 -bitexact`.

Rich bank: 7550590 → 5681378 bytes, saved 1869212 bytes. The byte counts in the table above are those of the 44.1 kHz files.
