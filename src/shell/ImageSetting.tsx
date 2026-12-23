import { CHOICES, image, texts } from './image';
import { Chips } from './StartScene';

const option = { id: 'image', label: texts.title, default: 'auto', choices: CHOICES.map((value) => ({ value, label: texts[value] })) };

/** For a game in 3D: what the device can hold, the richest picture, or a light one that never waits. */
export const ImageSetting = () => (
  <Chips option={option} value={image.choice.value} onChange={(value) => image.choose(CHOICES.find((choice) => choice === value)!)} />
);
