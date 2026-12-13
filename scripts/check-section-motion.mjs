// Run with Node 24: node scripts/check-section-motion.mjs (dev server on port 3000).
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const profile = await mkdtemp(join(tmpdir(), 'portfolio-motion-'));
const chrome = spawn(process.env.CHROME_BIN || '/opt/google/chrome/chrome', [
  '--headless', '--no-sandbox', '--disable-gpu',
  '--blink-settings=primaryHoverType=2,availableHoverTypes=2,primaryPointerType=4,availablePointerTypes=4', '--remote-debugging-port=9223',
  `--user-data-dir=${profile}`, 'about:blank',
], { stdio: 'ignore' });
let socket;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
try {
  let targets;
  for (let i = 0; i < 100; i++) {
    try { targets = await (await fetch('http://localhost:9223/json')).json(); break; }
    catch { await sleep(100); }
  }
  assert.ok(targets, 'Chrome started');
  socket = new WebSocket(targets.find(t => t.type === 'page').webSocketDebuggerUrl);
  await new Promise(resolve => socket.addEventListener('open', resolve, { once: true }));
  let id = 0;
  const pending = new Map();
  socket.addEventListener('message', ({ data }) => {
    const message = JSON.parse(data);
    if (message.id) { pending.get(message.id)?.(message); pending.delete(message.id); }
  });
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const key = ++id;
    pending.set(key, message => message.error ? reject(message.error) : resolve(message.result));
    socket.send(JSON.stringify({ id: key, method, params }));
  });
  const evaluate = async expression => (await send('Runtime.evaluate', { expression, returnByValue: true })).result.value;
  const waitFor = async expression => {
    for (let i = 0; i < 150; i++) { if (await evaluate(expression)) return; await sleep(100); }
    console.error(await evaluate(`JSON.stringify({url: location.href, reveals: window.reveals, main: !!document.querySelector(".portfolio-home"), scripts: document.scripts.length, cursor: document.querySelector(".portfolio-cursor")?.outerHTML, fine: matchMedia("(hover:hover) and (pointer:fine)").matches, text: document.body.innerText.slice(0,200)})`));
    assert.fail(`Timed out: ${expression}`);
  };
  const hydrationErrors = [];
  socket.addEventListener('message', ({ data }) => {
    const message = JSON.parse(data);
    const details = message.method === 'Runtime.exceptionThrown'
      ? message.params.exceptionDetails.exception?.description || message.params.exceptionDetails.text
      : message.method === 'Runtime.consoleAPICalled'
        ? message.params.args.map(argument => argument.description || argument.value || '').join(' ')
        : '';
    if (/hydration|hydrated|server rendered HTML/i.test(details)) hydrationErrors.push(details);
  });
  await send('Runtime.enable');
  await send('Page.enable');
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `
    window.reveals = [];
    window.pageEntrances = [];
    window.pageEntranceTargets = new Set();
    window.sectionVisibleBeforeEntrance = [];
    window.navbarShownDuringLoader = 0;
    setInterval(() => {
      const dialog = document.querySelector('.portfolio-loader[open], .portfolio-route-loading');
      if (!dialog) return;
      const hit = document.elementFromPoint(Math.round(innerWidth / 2), 32);
      if (hit?.closest('header')) window.navbarShownDuringLoader++;
    }, 25);
    const showModal = HTMLDialogElement.prototype.showModal;
    HTMLDialogElement.prototype.showModal = function() {
      window.loaderStarted = performance.now();
      return showModal.call(this);
    };
    const original = Element.prototype.animate;
    Element.prototype.animate = function(...args) {
      if (args[1]?.id === "entrance-pending") return original.apply(this, args);
      if (this.tagName === "DIALOG") {
        window.loaderExitFrames = args[0];
        window.loaderExitDuration = args[1].duration;
        window.loaderExitStarted = performance.now();
        return original.apply(this, args);
      }
      if (this.parentElement?.classList.contains('portfolio-home') && getComputedStyle(this).visibility !== 'hidden') {
        window.sectionVisibleBeforeEntrance.push(this.id || this.tagName);
      }
      if (this.closest('.page-motion') && !this.closest('.portfolio-home')) {
        window.pageEntranceTargets.add(this);
        window.pageEntrances.push({ tag: this.tagName, pending: this.getAnimations().some(animation => animation.id === 'entrance-pending') });
      }
      window.reveals.push(this.id || this.tagName);
      window.lastRevealDuration = args[1].duration;
      window.firstRevealAt ??= performance.now();
      return original.apply(this, args);
    };
  ` });
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
  await send('Page.navigate', { url: 'http://localhost:3000' });
  await waitFor('!!document.querySelector(".portfolio-loader.is-ready .portfolio-loader-name > span")');
  const typed = [];
  for (const expected of ['', 'A', 'Aa', 'Aan', 'Aanj', 'Aanja', 'Aanjar', 'Aanjar.']) {
    await waitFor(`document.querySelector('.portfolio-loader-name > span').textContent === ${JSON.stringify(expected)}`);
    typed.push(expected);
    assert.equal(await evaluate('document.querySelector(".portfolio-loader").getAnimations().length'), 0, 'Loader stays opaque while typing');
    assert.equal(await evaluate('getComputedStyle(document.querySelector(".portfolio-loader-name")).display'), 'flex', 'Cursor shares flex row with typed text');
  }
  assert.equal(typed.join('|'), '|A|Aa|Aan|Aanj|Aanja|Aanjar|Aanjar.', 'Every typing step appears');
  assert.ok(await evaluate(`(() => {
    const name = document.querySelector('.portfolio-loader-name');
    const cursor = getComputedStyle(name, '::after');
    return Math.abs(name.getBoundingClientRect().width - name.firstElementChild.getBoundingClientRect().width - parseFloat(cursor.width) - parseFloat(cursor.marginLeft)) < 2;
  })()`), 'Cursor sits directly after typed characters without reserved hidden letters');
  await waitFor('window.reveals?.length > 0');
  assert.equal(await evaluate('window.reveals[0]'), 'SECTION', 'Hero animates on load');
  assert.ok(await evaluate('window.firstRevealAt - window.loaderStarted >= 2750'), 'Loader allows slower typing to finish');
  await waitFor('document.querySelector(".portfolio-loader").open === false');
  assert.deepEqual(await evaluate('window.loaderExitFrames'), [{ opacity: 1 }, { opacity: 0 }], 'Loader crossfades without a curtain');
  assert.equal(await evaluate('window.loaderExitDuration'), 1000, 'Crossfade lasts one second');
  assert.ok(await evaluate('window.firstRevealAt - window.loaderExitStarted < 150'), 'Entrance overlaps loader fade');
  assert.equal(await evaluate('getComputedStyle(document.querySelector(".portfolio-loader"), "::backdrop").backgroundColor'), 'rgba(0, 0, 0, 0)', 'Backdrop allows page to show through fade');
  assert.equal(await evaluate('document.querySelector(".portfolio-loader-name > span").textContent'), 'Aanjar.', 'Typing finishes entire name');
  assert.equal(await evaluate('getComputedStyle(document.querySelector(".portfolio-loader-name")).transform'), 'none', 'Loader text does not zoom');
  assert.equal(await evaluate(`(() => {
    const route = document.createElement('div');
    route.className = 'portfolio-route-loading';
    route.innerHTML = '<span class="portfolio-loader-name">Aanjar.</span>';
    document.body.append(route);
    const name = getComputedStyle(route.firstChild).animationName;
    route.remove();
    return name;
  })()`), 'none', 'Route loader does not repeat the name animation');
  assert.equal(await evaluate('window.navbarShownDuringLoader'), 0, 'Navbar stays hidden behind the loader');
  assert.equal(await evaluate('window.lastRevealDuration'), 1200, 'Reveal lasts 1.2 seconds');
  assert.ok(await evaluate('window.reveals.length >= 3'), 'Hero reveals individual elements');
  await evaluate('document.querySelector("#portfolio").scrollIntoView()');
  await waitFor('window.reveals.includes("portfolio")');
  await evaluate('document.querySelector("#tech").scrollIntoView()');
  await waitFor('window.reveals.includes("tech")');
  await evaluate('document.querySelector("#portfolio").scrollIntoView()');
  await sleep(1400);
  assert.equal(await evaluate('window.reveals.filter(id => id === "portfolio").length'), 1, 'Scroll re-entry does not replay animations');
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  const before = await evaluate('window.reveals.length');
  await evaluate('document.querySelector("#contact-section").scrollIntoView()');
  await sleep(800);
  assert.equal(await evaluate('window.reveals.length'), before, 'Reduced motion skips reveals');
  assert.equal(await evaluate('document.querySelector(".hero-photo-container").getAnimations().length'), 0, 'Reduced motion leaves portrait static');
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  assert.equal(await evaluate('Math.round(document.querySelector(".hero-grid").getBoundingClientRect().width)'), 1280, 'Hero content widens to 1280px');
  assert.equal(await evaluate('Math.round(document.querySelector(".hero-grid").getBoundingClientRect().left)'), await evaluate('Math.round((document.documentElement.clientWidth - 1280) / 2)'), 'Hero centers 1280px content within usable viewport');
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  assert.ok(await evaluate('document.documentElement.scrollWidth <= innerWidth'), 'Mobile has no horizontal overflow');
  assert.deepEqual(await evaluate('window.sectionVisibleBeforeEntrance'), [], 'Sections stay hidden until entrance keyframes are installed');
  assert.equal(await evaluate('Array.from(document.querySelector(".portfolio-home").children).every(section => getComputedStyle(section).visibility === "visible")'), true, 'Reduced motion makes all pending sections visible');
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
  const detailUrls = [];
  for (const path of ['/projects', '/credentials', '/work', '/contact']) {
    await send('Page.navigate', { url: `http://localhost:3000${path}` });
    await waitFor('window.pageEntrances?.length > 0');
    assert.equal(await evaluate('document.querySelector(".page-motion").hasAttribute("data-page-enter")'), false, `${path}: page prepared`);
    assert.ok(await evaluate('window.pageEntrances.every(entry => entry.pending)'), `${path}: no flash before animation`);
    assert.equal(await evaluate(`Math.round(document.querySelector(${JSON.stringify(path === '/projects' || path === '/credentials' ? '.portfolio-list > section > div > div' : 'main > div > div')}).getBoundingClientRect().left)`), await evaluate('Math.round(document.querySelector("header").firstElementChild.firstElementChild.getBoundingClientRect().left)'), `${path}: content aligns with navbar`);
    if (path === '/projects' || path === '/credentials') {
      const detail = await evaluate(`document.querySelector('a[href^="${path}/"]')?.href`);
      assert.ok(detail, `${path}: detail link exists`);
      detailUrls.push(detail);
    }
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    await waitFor('document.getAnimations().every(animation => animation.id !== "entrance-pending")');
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    assert.ok(await evaluate('document.documentElement.scrollWidth <= innerWidth'), `${path}: no mobile overflow`);
    await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
  }
  for (const url of detailUrls) {
    await send('Page.navigate', { url });
    await waitFor('window.pageEntrances?.length > 0');
    assert.ok(await evaluate('window.pageEntrances.every(entry => entry.pending)'), 'Detail pages animate without initial flash');
    if (url.includes('/projects/')) {
      for (const label of ['Overview', 'Process', 'Features']) {
        await evaluate(`(() => {
          const tab = Array.from(document.querySelectorAll('[role="tab"]')).find(tab => tab.textContent === ${JSON.stringify(label)});
          tab?.click();
        })()`);
        await sleep(150);
        assert.deepEqual(await evaluate(`(() => {
          const main = document.querySelector('.portfolio-project-detail');
          const walker = document.createTreeWalker(main, NodeFilter.SHOW_TEXT);
          const uncovered = [];
          while (walker.nextNode()) {
            const node = walker.currentNode;
            if (!node.textContent.trim() || !node.parentElement.getClientRects().length) continue;
            let element = node.parentElement;
            while (element && !element.getAnimations().some(animation => animation.id === 'entrance-pending') && !window.pageEntranceTargets.has(element)) element = element.parentElement;
            if (!element) uncovered.push(node.textContent.trim());
          }
          return uncovered;
        })()`), [], `${label}: every visible text belongs to an entrance group`);
      }
      assert.ok(await evaluate(`Array.from(window.pageEntranceTargets).every(target => {
        let parent = target.parentElement;
        while (parent) {
          if (window.pageEntranceTargets.has(parent)) return false;
          parent = parent.parentElement;
        }
        return true;
      })`), 'Project detail does not stack parent and child entrances');
    }
  }
  await send('Page.navigate', { url: 'http://localhost:3000/projects' });
  await waitFor('window.pageEntrances?.length > 0');
  await evaluate(`(() => {
    window.pageEntrances = [];
    document.querySelector('a[href^="/projects/"]').click();
  })()`);
  await waitFor('location.pathname.startsWith("/projects/") && window.pageEntrances.length > 0');
  assert.ok(await evaluate('window.pageEntrances.every(entry => entry.pending)'), 'Client navigation prepares entrances before display');
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'hover', value: 'hover' }, { name: 'pointer', value: 'fine' }] });
  await sleep(1300);
  for (const expanded of [false, true]) {
    if (expanded) await evaluate('document.querySelector(".portfolio-gallery-open").click()');
    const selector = expanded ? '.portfolio-lightbox .portfolio-gallery-next' : '.portfolio-gallery-stage .portfolio-gallery-next';
    assert.ok(await evaluate(`!!document.querySelector(${JSON.stringify(selector)})`), 'Gallery has multiple screenshots');
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 2, y: 2 });
    await sleep(250);
    const before = await evaluate(`(() => { const r = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect(); return {x:r.x,y:r.y,width:r.width,height:r.height}; })()`);
    const point = { x: before.x + before.width / 2, y: before.y + 2 };
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...point });
    await sleep(300);
    const after = await evaluate(`(() => { const r = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect(); return {x:r.x,y:r.y,width:r.width,height:r.height}; })()`);
    assert.deepEqual(after, before, 'Gallery arrow hit area stays still on hover');
    assert.equal(await evaluate(`getComputedStyle(document.querySelector(${JSON.stringify(selector)} + ' svg')).translate`), 'none', 'Arrow icon stays still');
    const counter = await evaluate('document.querySelector(".portfolio-gallery-bar > span").textContent');
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', button: 'left', clickCount: 1, ...point });
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', button: 'left', clickCount: 1, ...point });
    await waitFor(`document.querySelector('.portfolio-gallery-bar > span').textContent !== ${JSON.stringify(counter)}`);
    if (expanded) await evaluate('document.querySelector(".portfolio-lightbox").close()');
  }
  await evaluate(`(() => {
    const fixture = document.createElement('div');
    fixture.id = 'cursor-check';
    fixture.style.cssText = 'position:fixed;left:20px;top:100px;z-index:9990;background:white;width:160px';
    fixture.innerHTML = '<button style="display:block;width:120px;height:40px">Check</button><input style="display:block;width:120px;height:40px" /><article class="portfolio-project-card" style="height:40px">Project</article><a href="#photo" class="hero-photo-wrapper" style="display:block;height:40px">Photo</a><a href="mailto:test@example.com" data-cursor="contact" style="display:block;height:40px">Contact</a><p style="width:120px;height:112px;line-height:56px;margin:0">Read me<br>Second line</p><div style="height:40px"></div>';
    document.body.append(fixture);
    document.dispatchEvent(new PointerEvent('pointermove', {pointerType:'mouse', clientX:40, clientY:120}));
  })()`);
  await sleep(50);
  assert.equal(await evaluate('!!document.querySelector(".portfolio-cursor-label")'), false, 'Typography cursor removed');
  for (const y of [120, 160, 200, 240, 280]) {
    await evaluate(`document.dispatchEvent(new PointerEvent('pointermove', {pointerType:'mouse', clientX:40, clientY:${y}}))`);
    await sleep(30);
    assert.equal(await evaluate('document.body.hasAttribute("data-custom-cursor")'), false, 'Clickable elements and inputs keep native cursor');
    assert.equal(await evaluate('getComputedStyle(document.querySelector(".portfolio-cursor-ring")).visibility'), 'hidden', 'No lens on clickable elements');
  }
  await evaluate(`(() => {
    const rect = document.querySelector('#cursor-check p').getBoundingClientRect();
    document.dispatchEvent(new PointerEvent('pointermove', {pointerType:'mouse', clientX:rect.right - 10, clientY:rect.top + 55}));
  })()`);
  await waitFor('document.body.hasAttribute("data-custom-cursor")');
  await sleep(250);
  assert.equal(await evaluate('getComputedStyle(document.querySelector(".portfolio-cursor-ring")).opacity'), '1', 'Whole paragraph including line gaps activates lens');
  assert.equal(await evaluate('getComputedStyle(document.querySelector(".portfolio-cursor-ring")).mixBlendMode'), 'difference', 'Lens inverts page');
  assert.equal(await evaluate('getComputedStyle(document.querySelector(".portfolio-cursor")).display'), 'contents', 'Parent does not isolate blending');
  assert.equal(await evaluate('getComputedStyle(document.querySelector(".portfolio-cursor")).pointerEvents'), 'none', 'Lens does not block interactions');
  await evaluate(`(() => {
    const rect = document.querySelector('#cursor-check p').getBoundingClientRect();
    document.dispatchEvent(new PointerEvent('pointermove', {pointerType:'mouse', clientX:rect.right + 10, clientY:rect.top + 55}));
  })()`);
  await sleep(30);
  assert.equal(await evaluate('document.body.hasAttribute("data-custom-cursor")'), true, 'Block keeps 14px tolerance');
  await evaluate(`(() => {
    const rect = document.querySelector('#cursor-check p').getBoundingClientRect();
    document.dispatchEvent(new PointerEvent('pointermove', {pointerType:'mouse', clientX:40, clientY:rect.bottom + 30}));
  })()`);
  await waitFor('!document.body.hasAttribute("data-custom-cursor")');
  await sleep(50);
  assert.ok(await evaluate('Number(getComputedStyle(document.querySelector(".portfolio-cursor-ring")).opacity) > 0'), 'Lens fades away instead of abruptly disappearing');
  await sleep(220);
  assert.equal(await evaluate('getComputedStyle(document.querySelector(".portfolio-cursor-ring")).opacity'), '0', 'Lens finishes exit');
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  assert.equal(await evaluate('getComputedStyle(document.querySelector(".portfolio-cursor-ring")).transitionDuration'), '0s', 'Reduced motion skips lens transitions');
  await evaluate("document.dispatchEvent(new PointerEvent('pointermove', {pointerType:'touch', clientX:40, clientY:320}))");
  assert.equal(await evaluate('document.body.hasAttribute("data-custom-cursor")'), false, 'Touch uses native behavior');
  await evaluate('document.querySelector("#cursor-check").remove()');
  await send('Emulation.setEmulatedMedia', {features:[{name:'prefers-reduced-motion',value:'no-preference'}]});
  for (let visit = 0; visit < 2; visit++) {
    await evaluate(`document.querySelector('header a[href="/projects"]').click()`);
    await waitFor('location.pathname === "/projects" && !!document.querySelector(".portfolio-list")');
    await evaluate(`(() => {
      window.reveals = [];
      window.loaderStarted = undefined;
      window.returnHomeAt = performance.now();
      document.querySelector('header a[href="/"]').click();
    })()`);
    await waitFor('location.pathname === "/" && !!document.querySelector(".portfolio-home") && window.reveals.length > 0');
    assert.equal(await evaluate('!!document.querySelector(".portfolio-loader")'), false, 'Returning home does not mount intro loader');
    assert.equal(await evaluate('window.loaderStarted'), undefined, 'Returning home never opens modal loader');
    assert.equal(await evaluate('!!document.querySelector(".portfolio-route-loading")'), false, 'Internal navigation avoids full-screen route fallback');
  }
  await send('Page.navigate', {url:'http://localhost:3000/contact'});
  await waitFor(`!!document.querySelector('main[data-cursor="contact"]') && window.pageEntrances?.length > 0`);
  await evaluate(`document.querySelector('header a[href="/"]').click()`);
  await waitFor('location.pathname === "/" && !!document.querySelector(".portfolio-home")');
  assert.equal(await evaluate('!!document.querySelector(".portfolio-loader")'), false, 'Opening another page first then navigating home skips intro');
  await send('Emulation.setEmulatedMedia', {features:[{name:'prefers-reduced-motion',value:'no-preference'}]});
  await send('Page.reload', {ignoreCache:true});
  await waitFor('window.loaderStarted > 0');
  assert.equal(await evaluate('document.querySelector(".portfolio-loader").open'), true, 'Refresh still opens full loader');
  await waitFor('window.reveals.length > 0');
  assert.ok(await evaluate('window.firstRevealAt - window.loaderStarted >= 2750'), 'Refresh keeps approved intro timing');
  assert.deepEqual(hydrationErrors, [], 'No hydration mismatches on refresh or client navigation');
  console.log('PASS: hydration, first-load intro, fast home returns, refresh, page motion, gallery, cursor');
} finally {
  socket?.close();
  const exited = new Promise(resolve => chrome.once('exit', resolve));
  chrome.kill();
  await exited;
  await rm(profile, { recursive: true, force: true, maxRetries: 5 }).catch(() => {});
}
