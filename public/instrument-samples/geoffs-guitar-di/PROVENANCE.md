# Geoff’s Guitar DI electric guitar

“Geoff’s Guitar DI” by **Geoffrey Waggott**, copyright 2026, licensed under
[Creative Commons Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/).
The [v1.0 release](https://github.com/gwaggott/geoffs-guitar-di/releases/tag/v1.0)
contains the [source licence](https://github.com/gwaggott/geoffs-guitar-di/blob/v1.0/LICENSE).
It waives attribution for rendered music and requires attribution when sharing the
recordings, including edited copies such as these. The release archive
`geoffs-guitar-di-2026-11-26.zip` was verified against the published SHA-256
`7f93503623dc2f9e3a410aa58047406a5f08194305678913a6430c2480c8df57`.

Cordes d’ambre uses the medium-picked bridge DI recordings listed below.
We trimmed the lead-in, scaled levels, faded the edges and encoded mono 44.1 kHz
FLACs up to four seconds long. The light bank uses nine shorter mono 32 kHz,
48 kbit/s MP3s (40, 44, 49, 52, 56, 60, 64, 68, 72), up to 2.6 seconds long.
Pitches between roots use the closest recording with adjusted playback speed.
Only the selected guitar’s device-appropriate bank is requested when sound effects
are active in a round.

| MIDI | Source sample | MIDI | Source sample |
| ---: | --- | ---: | --- |
| 40 | `LowE_f00_med.flac` | 59 | `B_f00_med.flac` |
| 41 | `LowE_f01_med.flac` | 60 | `B_f01_med.flac` |
| 44 | `LowE_f04_med.flac` | 61 | `A_f16_med.flac` |
| 45 | `A_f00_med.flac` | 62 | `G_f07_med.flac` |
| 46 | `A_f01_med.flac` | 63 | `B_f04_med.flac` |
| 47 | `LowE_f07_med.flac` | 64 | `HighE_f00_med.flac` |
| 49 | `A_f04_med.flac` | 65 | `HighE_f01_med.flac` |
| 50 | `D_f00_med.flac` | 66 | `B_f07_med.flac` |
| 51 | `D_f01_med.flac` | 67 | `A_f22_med.flac` |
| 52 | `A_f07_med.flac` | 68 | `HighE_f04_med.flac` |
| 53 | `LowE_f13_med.flac` | 69 | `B_f10_med.flac` |
| 54 | `D_f04_med.flac` | 71 | `HighE_f07_med.flac` |
| 55 | `G_f00_med.flac` | 72 | `B_f13_med.flac` |
| 56 | `G_f01_med.flac` | | |
| 57 | `D_f07_med.flac` | | |
| 58 | `A_f13_med.flac` | | |

The [upstream licence](https://github.com/gwaggott/geoffs-guitar-di/blob/v1.0/LICENSE)
covers the samples, SFZ mappings and measurements under CC BY 4.0 and the Python
scripts in `tools/` under MIT. The game uses those DI recordings with its own
[Web Audio amp](../../../src/audio/guitar-amp.ts), which uses input filtering,
oversampled soft clipping and speaker filtering. The game applies delayed
vibrato to the sample playback.
