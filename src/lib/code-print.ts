// Typeset once. Pointer movement only changes the position of a soft mask.
const source = [
  "const name = 'Lavkush Maurya';",
  "const city = 'Bengaluru, India';",
  "const role = 'Full stack developer';",
  'function greet(name: string) {',
  '  return `Hello, ${name}!`;',
  '}',
  'const message = greet(name);',
  'console.log(message, role, city);',
].join(' ');

function typeset(image: HTMLImageElement, canvas: HTMLCanvasElement) {
  const columns = 150;
  const rows = 90;
  const grid = document.createElement('canvas');
  grid.width = columns;
  grid.height = rows;
  const sampler = grid.getContext('2d');
  const ink = canvas.getContext('2d');
  if (!sampler || !ink) return false;
  sampler.drawImage(image, 0, 0, columns, rows);
  const pixels = sampler.getImageData(0, 0, columns, rows).data;
  ink.fillStyle = 'white';
  ink.fillRect(0, 0, canvas.width, canvas.height);
  ink.font = 'bold 20px monospace';

  for (let i = 0; i < columns * rows; i++) {
    const tone = 1 - pixels[i * 4] / 255;
    if (tone < .055) continue;
    const x = (i % columns) * 12;
    const y = Math.floor(i / columns) * 20;
    ink.fillStyle = '#fa4118';
    ink.globalAlpha = Math.min(1, tone ** 3 * 1.14);
    ink.fillRect(x, y, 12, 20);
    ink.fillStyle = tone > .77 ? '#941904' : '#f03b12';
    ink.globalAlpha = Math.min(1, tone * 1.55);
    ink.fillText(source[i % source.length], x, y + 16);
  }
  return true;
}

export async function mountCodePrint(print: HTMLElement) {
  const image = print.querySelector('img')!;
  const canvas = print.querySelector('canvas')!;
  if (!matchMedia('(any-hover: hover)').matches || !CSS.supports('mask-image', 'radial-gradient(black, transparent)')) return;
  try {
    await image.decode();
    canvas.width = canvas.height = 1800;
    if (!typeset(image, canvas)) return;
  } catch {
    // Keep the original photo when browser privacy settings block sampling.
    return;
  }

  function hide() {
    canvas.classList.remove('revealed');
  }
  print.addEventListener('pointermove', event => {
    if (event.pointerType === 'touch' || event.buttons) return hide();
    canvas.style.setProperty('--x', event.offsetX + 'px');
    canvas.style.setProperty('--y', event.offsetY + 'px');
    canvas.classList.add('revealed');
  });
  print.addEventListener('pointerleave', hide);
  print.addEventListener('pointercancel', hide);
  window.addEventListener('blur', hide);
  window.addEventListener('scroll', hide, { passive: true });
}
