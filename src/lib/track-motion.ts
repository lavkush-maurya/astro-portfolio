/** Drive the chase camera from the same smoothed RPM as the needle. */
export function trackMotion(poster: HTMLElement) {
  const scene = poster.querySelector<HTMLElement>('.scene')!;
  const circuit = scene.querySelector<HTMLImageElement>('.circuit')!;
  const machine = scene.querySelector<HTMLElement>('.machine')!;
  const lights = scene.querySelector<HTMLElement>('.lights')!;
  const asphalt = scene.querySelector<HTMLElement>('.asphalt')!;
  const slipstream = scene.querySelector<HTMLElement>('.slipstream')!;
  const beams = scene.querySelector<HTMLElement>('.beams')!;
  const glint = scene.querySelector<HTMLElement>('.glint')!;
  let moving = false;
  let travel = 0;
  let ready = false;

  // If the extra layer can't load, keep the original composition intact.
  if (CSS.supports('clip-path', 'url(#apex-rider)')) {
    const load = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      load.disconnect();
      circuit.decode().then(() => {
        scene.classList.add('ready');
        ready = true;
      }).catch(() => {});
    });
    load.observe(poster);
  }

  return function move(rpm: number, seconds: number) {
    if (!ready) return;
    if (!rpm) {
      if (!moving) return;
      moving = false;
      glint.style.opacity = slipstream.style.opacity = beams.style.opacity = '0';
      machine.style.transform = lights.style.transform = asphalt.style.transform = '';
      return;
    }

    // Distance in frame widths. Cap the step after a dropped frame.
    moving = true;
    const speed = rpm * (2 - rpm);
    travel += Math.min(.05, seconds) * speed * 1.65;
    const phase = travel * Math.PI * 2;
    const bank = 1.1 + .82 * Math.sin(phase * .27);
    const suspension = .13 * Math.sin(phase * 2) + .07 * Math.sin(phase * 3.7);
    const offset = -.75 + .55 * Math.sin(phase * .42);
    machine.style.transform =
      `translate3d(${offset * speed}%, ${(2.3 + suspension) * speed}%, 0) ` +
      `rotate(${bank * speed}deg) scale(${1 + .048 * speed})`;
    // Two identical tiles per strip. Align their travel to the track perspective.
    asphalt.style.transform = `skewY(4deg) translate3d(${(travel % 1 - 1) * 50}%,0,0)`;
    lights.style.transform = `skewY(-6deg) translate3d(${(travel * .41 % 1 - 1) * 50}%,0,0)`;
    slipstream.style.opacity = String(Math.min(1, speed * 2.2));
    beams.style.opacity = String(speed);
    // Catch a passing track light on the visor and fairing.
    const pass = (travel * .68) % 1;
    glint.style.transform = `translate3d(${pass * 220}%, ${pass * 24}%, 0)`;
    glint.style.opacity = String(speed * Math.sin(pass * Math.PI));
  };
}
