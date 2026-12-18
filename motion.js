(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const audio = document.querySelector('audio');
  if (audio) {
    const sync = () => document.body.classList.toggle('listening', !audio.paused && !audio.ended);
    for (const event of ['playing','pause','ended','emptied']) audio.addEventListener(event,sync);
    sync();
  }
  // Event delegation also covers library rows and controls replaced during playback.
  let pending;
  document.addEventListener('pointermove', event => {
    if (reduce.matches || pending) return;
    const button = event.target.closest('button');
    if (!button) return;
    pending = requestAnimationFrame(() => {
      pending = 0;
      if (!button.isConnected) return;
      const rect = button.getBoundingClientRect();
      button.style.setProperty('--light-x',`${event.clientX-rect.left}px`);
      button.style.setProperty('--light-y',`${event.clientY-rect.top}px`);
    });
  },{passive:true});
  document.addEventListener('pointerdown', event => {
    const button = event.target.closest('button');
    if (!button || reduce.matches || event.button !== 0) return;
    const rect = button.getBoundingClientRect();
    const film = document.createElement('span');
    const drop = document.createElement('span');
    const radius = Math.hypot(rect.width,rect.height);
    film.setAttribute('aria-hidden','true');
    film.style.cssText='position:absolute;inset:0;overflow:hidden;pointer-events:none;border-radius:inherit';
    drop.style.cssText=`position:absolute;border-radius:50%;background:radial-gradient(#fff1,#fff6 70%,#fff0 72%);width:${radius*2}px;height:${radius*2}px;left:${event.clientX-rect.left-radius}px;top:${event.clientY-rect.top-radius}px`;
    button.append(film);film.append(drop);
    const wave = drop.animate([{transform:'scale(0)',opacity:.85},{transform:'scale(1)',opacity:0}],{duration:520,easing:'ease-out'});
    wave.onfinish = wave.oncancel = () => film.remove();
  },{passive:true});
})();
