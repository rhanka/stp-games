export function CarouselDots({ items, active, label, onChoose }: {
  items: readonly string[];
  active: number;
  label(index: number): string;
  onChoose(index: number): void;
}) {
  return <div class="carousel__dots">
    {items.map((id, index) => <button key={id} type="button" aria-label={label(index)}
      aria-current={index === active ? 'true' : undefined} onClick={() => onChoose(index)}>
      <span class="carousel__dot" aria-hidden="true" />
    </button>)}
  </div>;
}
