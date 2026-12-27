import { useId } from 'preact/hooks';
import { formatNumber, language } from '../../core/i18n';
import { SPEEDS, VOICES, voicePreferences } from '../../voice/preferences';
import { Select } from '../Select';
import './recording.css';

const names = { julien: 'Julien', lea: 'Léa', device: 'Voix de l’appareil' };

export function RecordingChoices() {
  const description = useId();
  const { voice, speed } = voicePreferences.state.value;
  const french = language === 'fr';
  return (
    <div class="g-voice-settings">
      {french && <>
        <Select label="Voix française" value={voice} describedBy={description} options={VOICES.map((choice) => [choice, names[choice]])}
          onChange={(value) => {
            const choice = VOICES.find((item) => item === value);
            if (choice) voicePreferences.set('voice', choice);
          }} />
        <small id={description}>Voix de synthèse. Les enregistrements sont disponibles en ligne.</small>
      </>}
      <Select label={french ? 'Vitesse de lecture' : 'Reading speed'} value={String(speed)} options={SPEEDS.map((choice) => [String(choice), `${formatNumber(choice)}×`])}
        onChange={(value) => {
          const choice = SPEEDS.find((item) => String(item) === value);
          if (choice) voicePreferences.set('speed', choice);
        }} />
    </div>
  );
}
