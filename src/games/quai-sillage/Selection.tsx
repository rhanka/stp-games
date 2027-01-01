import type { ComponentProps } from "preact";
import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import { Carousel } from "../../carousel/Carousel";
import type { GameSelection } from "../../core/contract";
import { Icon } from "../../shell/theme/Icon";
import { GarageStage } from "./GarageStage";
import { creditsFor, modelLicence, roadType } from "./garage";
import { carIds, carOf, cars } from "./models";
import { texts } from "./texts";
import "./garage.css";

const items = carIds.map(id => ({ id, label: cars[id].name, content: null }));

export function Selection({ options, onClose, onStart }: ComponentProps<GameSelection["Panel"]>) {
  const initial = carIds.indexOf(carOf(options.voiture));
  const [index, setIndex] = useState(initial);
  const [moving, setMoving] = useState(false);
  const settled = useRef(initial);
  const sliding = useRef(false);
  const [jump, setJump] = useState({ index: initial, key: 0 });
  const position = useRef(initial);
  const turns = useRef(0);
  const [flat, setFlat] = useState(options.vue === "2d");
  const wake = useRef<() => void>(() => {});
  const heading = useRef<HTMLHeadingElement>(null);
  const car = carIds[index];
  const credits = useRef<HTMLDetailsElement>(null);

  useLayoutEffect(() => heading.current?.focus({ preventScroll: true }), []);

  useEffect(() => {
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      event.preventDefault();
      if (credits.current?.open) {
        credits.current.open = false;
        credits.current.querySelector("summary")?.focus();
      } else onClose();
    };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [onClose]);

  const updateMotion = () => {
    const moving = Math.abs(position.current - (settled.current + turns.current * carIds.length)) >= 0.02;
    if (moving === sliding.current) return;
    sliding.current = moving;
    setMoving(moving);
  };

  return <main class="g-theme wake-selection" aria-labelledby="wake-garage">
    <header class="wake-selection-head">
      <button type="button" class="wake-back" aria-label={texts.back} onClick={onClose}><Icon name="back" /></button>
      <div>
        <p>{texts.title}</p>
        <h1 id="wake-garage" tabIndex={-1} ref={heading}>{texts.garage}</h1>
      </div>
    </header>
    <Carousel label={texts.car} labels={texts.carousel} items={items} loop instant={flat} index={jump.index} listKey={String(jump.key)}
      onSettle={value => {
        settled.current = value;
        wake.current?.();
        setIndex(value);
        updateMotion();
      }}
      onPosition={(value, wrapped = 0) => {
        turns.current += wrapped;
        position.current = value + turns.current * carIds.length;
        updateMotion();
        wake.current?.();
      }}
      background={<GarageStage index={index} position={position} wake={wake} flat={flat} fallback={() => setFlat(true)} />}
      details={<div class="wake-car-name">
        <h2>{cars[car].name}</h2>
        <p>{roadType(car)}</p>
      </div>}
    />
    <div class="wake-dots" role="group" aria-label={texts.car}>
      {carIds.map((id, i) => <button key={id} type="button" aria-current={index === i ? "true" : undefined}
        aria-label={`${cars[id].name}, ${texts.carousel.position(i + 1, carIds.length)}`}
        onClick={() => setJump({ index: i, key: jump.key + 1 })} />)}
    </div>
    <footer class="wake-selection-foot">
      <button type="button" class="wake-confirm" data-round-confirm aria-disabled={moving || undefined} onClick={() => {
        if (!sliding.current) onStart({ ...options, voiture: carIds[settled.current] });
      }}>{texts.startRace}<Icon name="next" /></button>
      <details class="wake-credits" ref={credits}>
        <summary>{texts.modelCredits}</summary>
        <div class="wake-credit-list">
          {creditsFor(car).map(({ id, role }) => {
            const { title, author, source } = cars[id];
            return <p key={id}>{role && <><strong>{role}</strong> · </>}“{title}” {texts.by}{" "}
              <a href={source} target="_blank" rel="noreferrer">{author}</a>,{" "}
              <a href={modelLicence} target="_blank" rel="noreferrer">CC BY 4.0</a> · {texts.modified}
            </p>;
          })}
        </div>
      </details>
    </footer>
  </main>;
}
