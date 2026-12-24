/** What a stroke and a note sound like. Their look is shared too. */
import type { SoundEffect } from '../../core/contract';
import type { Tone } from '../format';
import './tones.css';

export const HEARD: Readonly<Record<Tone, SoundEffect>> = { long: 'bump', short: 'tap', low: 'low', middle: 'middle', high: 'high' };
