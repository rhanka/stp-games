import { CHOICES, imageOf } from './image';
import { texts } from './imageTexts';
import { Chips } from './StartScene';

const option = { id: 'image', label: texts.title, default: 'auto', choices: CHOICES.map((value) => ({ value, label: texts[value] })) };

/** For a game in 3D: what the device can hold, the richest picture, or a light one that never waits. */
export function ImageSetting({ game }: { game: string }) {
  const { choice, choose } = imageOf(game);
  return <Chips option={option} value={choice.value} onChange={(value) => choose(CHOICES.find((one) => one === value)!)} />;
}
