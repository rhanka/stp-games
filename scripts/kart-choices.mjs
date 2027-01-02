// Selects the same items as a player for the kart screenshots.
const choices = {
  vehicle: ['lame', 'frelon', 'bulldog', 'comete'],
  driver: ['nox', 'vesper', 'bison', 'moka', 'suie', 'remi', 'croc'],
  race: ['paris', 'plage', 'jungle', 'col', 'paris-etoile'],
};

export async function showKartChoice(page, step, value) {
  const panel = page.locator(`.kart-selection[data-step="${step}"]`);
  const track = panel.locator('.carousel__track');
  await track.waitFor();
  if (value === undefined) return panel;
  const index = choices[step].indexOf(value);
  if (index < 0) throw new Error(`Unknown ${step}: ${value}`);
  await track.press('Home');
  for (let i = 0; i < index; i++) await track.press('ArrowRight');
  await track.locator('.carousel__item').nth(index).and(track.locator('.carousel__item:not([inert])')).waitFor();
  return panel;
}

export async function startKartCarousel(page, { bolide, pilote, circuit }) {
  for (const [step, value] of [['vehicle', bolide], ['driver', pilote], ['race', circuit]]) {
    const panel = await showKartChoice(page, step, value);
    await panel.locator('.kart-confirm').click();
  }
}
