/* =====================================================================
   LIZI Air 官网交互
   - 首屏：歌词粒子聚字（移植自主应用 particles.js，深色适配）
   - 形态区：滚动监听切换大图 + 缩略图
   - 顶栏 / 移动菜单 / 滚动揭示
   所有 DOM 取值均判空，避免结构变更导致运行时错误。
   ===================================================================== */
(() => {
  "use strict";
  const $ = (s, c = document) => (c || document).querySelector(s);
  const $$ = (s, c = document) => Array.from((c || document).querySelectorAll(s));

  /* ---------------- 顶栏 & 移动菜单 ---------------- */
  const nav = $("#nav");
  if (nav) {
    const onScroll = () => nav.classList.toggle("is-scrolled", window.scrollY > 30);
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();

    const burger = $("#navBurger");
    const closeMenu = () => {
      nav.classList.remove("is-open");
      document.body.classList.remove("is-locked");
      if (burger) {
        burger.setAttribute("aria-expanded", "false");
        burger.setAttribute("aria-label", "打开菜单");
      }
    };
    if (burger) {
      burger.addEventListener("click", () => {
        const open = nav.classList.toggle("is-open");
        document.body.classList.toggle("is-locked", open);
        burger.setAttribute("aria-expanded", String(open));
        burger.setAttribute("aria-label", open ? "关闭菜单" : "打开菜单");
      });
    }
    $$("#nav .nav__links a").forEach((a) => a.addEventListener("click", closeMenu));
    // Esc 关闭 + 点击菜单外部关闭
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && nav.classList.contains("is-open")) closeMenu();
    });
    document.addEventListener("click", (e) => {
      if (!nav.classList.contains("is-open")) return;
      if (!e.target.closest("#nav")) closeMenu();
    });
  }

  /* ---------------- 滚动揭示 ---------------- */
  const reveals = $$(".reveal");
  if (reveals.length && "IntersectionObserver" in window) {
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.isIntersecting && e.target.classList.add("is-visible")),
      { threshold: 0.12 }
    );
    reveals.forEach((el) => io.observe(el));
  } else {
    reveals.forEach((el) => el.classList.add("is-visible"));
  }

  /* ---------------- 形态区：滚动切换 ---------------- */
  const stageImg = $("#stageImg");
  const stageCap = $("#stageCap");
  const steps = $$(".step");
  const thumbs = $$(".thumb");

  function setStage(i) {
    if (i < 0 || i >= thumbs.length) return;
    const t = thumbs[i];
    const img = t.dataset.img;
    const cap = t.dataset.cap;
    if (stageImg && stageImg.getAttribute("src") !== img) {
      stageImg.style.opacity = "0";
      const pre = new Image();
      pre.onload = () => {
        stageImg.src = img;
        stageImg.style.opacity = "1";
        stageImg.alt = "歌词形态：" + cap.split(" · ")[0];
        if (stageCap) stageCap.textContent = cap;
      };
      pre.src = img;
    } else if (stageCap) {
      stageCap.textContent = cap;
    }
    thumbs.forEach((x, idx) => {
      const on = idx === i;
      x.classList.toggle("is-on", on);
      x.setAttribute("aria-selected", String(on));
      x.tabIndex = on ? 0 : -1;
    });
    steps.forEach((x, idx) => x.classList.toggle("is-on", idx === i));
  }

  // 缩略图点击
  thumbs.forEach((t, i) =>
    t.addEventListener("click", () => {
      setStage(i);
      const s = steps[i];
      if (s) s.scrollIntoView({ behavior: "smooth", block: "center" });
    })
  );

  // Tab 方向键（role=tablist 的键盘约定）
  thumbs.forEach((t, i) => {
    t.addEventListener("keydown", (e) => {
      let n = -1;
      if (e.key === "ArrowRight" || e.key === "ArrowDown") n = (i + 1) % thumbs.length;
      else if (e.key === "ArrowLeft" || e.key === "ArrowUp") n = (i - 1 + thumbs.length) % thumbs.length;
      else if (e.key === "Home") n = 0;
      else if (e.key === "End") n = thumbs.length - 1;
      if (n < 0) return;
      e.preventDefault();
      setStage(n);
      thumbs[n].focus();
    });
  });

  // 右侧步骤也可点击 / 回车切换
  steps.forEach((s, i) => {
    const go = (e) => {
      if (e.type === "keydown" && e.key !== "Enter" && e.key !== " ") return;
      if (e.type === "keydown") e.preventDefault();
      setStage(i);
      const shot = document.getElementById("stageShot");
      if (shot) shot.scrollIntoView({ behavior: "smooth", block: "center" });
    };
    s.addEventListener("click", go);
    s.addEventListener("keydown", go);
  });

  // 滚动监听：哪条 step 接近视口中心就激活
  if (steps.length && "IntersectionObserver" in window) {
    const spy = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) {
            const idx = Number(e.target.dataset.i);
            if (!Number.isNaN(idx)) setStage(idx);
          }
        });
      },
      { rootMargin: "-45% 0px -45% 0px", threshold: 0 }
    );
    steps.forEach((s) => spy.observe(s));
  }

  /* ---------------- 首屏粒子聚字 ---------------- */
  const cv = $("#heroCanvas");
  if (cv && cv.getContext) {
    const ctx = cv.getContext("2d");
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let W = 0, H = 0, dpr = 1;
    let parts = [];
    let shape = null;
    let raf = 0, last = 0, paused = false, heroVisible = true;

    const cache = new Map();
    function sampleText(text, weight = 700) {
      const key = `${text}|${weight}`;
      if (cache.has(key)) return cache.get(key);
      const SS = 280;
      const off = document.createElement("canvas");
      off.width = off.height = SS;
      const g = off.getContext("2d", { willReadFrequently: true });
      g.fillStyle = "#fff";
      g.textAlign = "center";
      g.textBaseline = "middle";
      let size = SS * 0.86;
      for (let i = 0; i < 40; i++) {
        g.font = `${weight} ${size}px "Fraunces", "Geist", system-ui, sans-serif`;
        const m = g.measureText(text);
        const w = m.width;
        const h = (m.actualBoundingBoxAscent || size * 0.7) + (m.actualBoundingBoxDescent || size * 0.2);
        if (w <= SS * 0.86 && h <= SS * 0.8) break;
        size *= 0.9;
      }
      g.fillText(text, SS / 2, SS / 2);
      const d = g.getImageData(0, 0, SS, SS).data;
      const px = [];
      for (let y = 0; y < SS; y++)
        for (let x = 0; x < SS; x++)
          if (d[(y * SS + x) * 4 + 3] > 130) px.push(x, y);
      const pts = new Float32Array(px.length);
      for (let i = 0; i < px.length; i++) pts[i] = px[i] / SS - 0.5;
      let mx = 0, my = 0;
      for (let i = 0; i < pts.length; i += 2) {
        mx = Math.max(mx, Math.abs(pts[i]));
        my = Math.max(my, Math.abs(pts[i + 1]));
      }
      const out = { pts, n: px.length / 2, mx: Math.max(mx, 0.02), my: Math.max(my, 0.02) };
      cache.set(key, out);
      return out;
    }

    function build() {
      const n = Math.max(900, Math.min(2600, Math.round((W * H) / 110)));
      parts = new Array(n);
      for (let i = 0; i < n; i++) {
        parts[i] = {
          x: W / 2 + (Math.random() - 0.5) * W * 0.6,
          y: H / 2 + (Math.random() - 0.5) * H * 0.6,
          vx: 0, vy: 0, nx: Math.random() - 0.5, ny: Math.random() - 0.5,
          phase: Math.random() * Math.PI * 2,
          freq: 0.0006 + Math.random() * 0.0016,
          size: 1 + Math.random() * 1.1,
          accent: i % 29 === 0,
        };
      }
    }

    function resize() {
      const r = cv.getBoundingClientRect();
      W = Math.max(1, Math.round(r.width));
      H = Math.max(1, Math.round(r.height));
      dpr = Math.min(2, window.devicePixelRatio || 1);
      cv.width = Math.round(W * dpr);
      cv.height = Math.round(H * dpr);
      cv.style.width = W + "px";
      cv.style.height = H + "px";
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      build();
      if (shape) assign(shape);
      draw(performance.now(), true);
    }

    function assign(s) {
      const n = parts.length;
      const tAng = new Float32Array(s.n);
      for (let i = 0; i < s.n; i++) tAng[i] = Math.atan2(s.pts[i * 2 + 1], s.pts[i * 2]);
      const tOrder = Array.from({ length: s.n }, (_, i) => i).sort((a, b) => tAng[a] - tAng[b]);
      const pAng = new Float32Array(n);
      for (let i = 0; i < n; i++) pAng[i] = Math.atan2(parts[i].y - H / 2, parts[i].x - W / 2);
      const pOrder = Array.from({ length: n }, (_, i) => i).sort((a, b) => pAng[a] - pAng[b]);
      for (let k = 0; k < n; k++) {
        const p = parts[pOrder[k]];
        const ti = tOrder[Math.min(s.n - 1, Math.floor((k * s.n) / n))];
        p.nx = s.pts[ti * 2];
        p.ny = s.pts[ti * 2 + 1];
      }
    }

    function draw(now, once) {
      if (!once && paused) { raf = 0; return; }
      if (!once) raf = requestAnimationFrame(draw);
      const dt = last ? Math.min(64, now - last) : 16.67;
      last = now;
      const f = Math.min(2.5, dt / 16.67);
      const S = shape
        ? Math.min((W * 0.74) / (2 * shape.mx), (H * 0.7) / (2 * shape.my))
        : Math.min(W * 0.6, H * 0.6);
      ctx.clearRect(0, 0, W, H);
      const ink = new Path2D();
      const acc = new Path2D();
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i];
        const wob = Math.sin(now * p.freq + p.phase) * 1.4;
        const tx = W / 2 + p.nx * S + wob;
        const ty = H / 2 + p.ny * S + wob;
        if (once || (tx - p.x) ** 2 + (ty - p.y) ** 2 > 6400) {
          p.x = tx; p.y = ty; p.vx = 0; p.vy = 0;
        }
        p.vx += (tx - p.x) * 0.12 * f;
        p.vy += (ty - p.y) * 0.12 * f;
        p.vx *= Math.pow(0.8, f);
        p.vy *= Math.pow(0.8, f);
        p.x += p.vx * f;
        p.y += p.vy * f;
        (p.accent ? acc : ink).rect(p.x, p.y, p.size, p.size);
      }
      // 深色适配：主粒子偏白，accent 为品牌红
      ctx.fillStyle = "rgba(244, 244, 245, 0.55)";
      ctx.fill(ink);
      ctx.fillStyle = "rgba(232, 52, 74, 0.92)";
      ctx.fill(acc);
      if (once) raf = 0;
    }

    function scatter() {
      for (const p of parts) {
        const dx = p.x - W / 2, dy = p.y - H / 2;
        const d = Math.hypot(dx, dy) || 1;
        p.vx += (dx / d) * (6 + Math.random() * 8);
        p.vy += (dy / d) * (6 + Math.random() * 8);
      }
    }

    const hero = $(".hero");
    shape = sampleText("LIZI");
    resize();
    if (hero) hero.addEventListener("click", (e) => {
      // 点击 CTA / 链接时不散开，避免干扰真实操作
      if (e.target.closest("a, button")) return;
      scatter();
      if (reduced) draw(performance.now(), true);
    });
    if ("ResizeObserver" in window) new ResizeObserver(() => resize()).observe(cv);
    window.addEventListener("resize", resize);
    if (!reduced) raf = requestAnimationFrame(draw);
    else draw(performance.now(), true);

    // 离开视口 / 切到后台时暂停粒子动画，省电
    const setPaused = (v) => {
      if (v === paused) return;
      paused = v;
      if (!paused && !reduced && !raf) {
        last = 0;
        raf = requestAnimationFrame(draw);
      }
    };
    const syncPause = () => setPaused(!heroVisible || document.hidden);
    if (hero && "IntersectionObserver" in window) {
      new IntersectionObserver(
        (es) => es.forEach((e) => { heroVisible = e.isIntersecting; syncPause(); }),
        { threshold: 0 }
      ).observe(hero);
    }
    document.addEventListener("visibilitychange", syncPause);

    // 几秒后轻轻切到 235，再切回 LIZI，保持活力（不抢戏）
    let seq = 0;
    const seqText = ["LIZI", "235", "AIR"];
    setInterval(() => {
      if (reduced || paused || document.hidden) return;
      seq = (seq + 1) % seqText.length;
      shape = sampleText(seqText[seq]);
      assign(shape);
    }, 5200);
  }

  /* ---------------- 顶部滚动进度条 ---------------- */
  const scrollbarFill = $("#scrollbar span");
  if (scrollbarFill) {
    let ticking = false;
    const update = () => {
      const doc = document.documentElement;
      const max = doc.scrollHeight - doc.clientHeight;
      const pct = max > 0 ? (doc.scrollTop / max) * 100 : 0;
      scrollbarFill.style.width = pct + "%";
      ticking = false;
    };
    const onScroll = () => {
      if (!ticking) { ticking = true; requestAnimationFrame(update); }
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", update, { passive: true });
    update();
  }

  /* ---------------- 导航滚动高亮（scroll-spy） ---------------- */
  const navLinks = $$("#nav .nav__links a");
  const spyTargets = navLinks
    .map((a) => {
      const id = (a.getAttribute("href") || "").split("#")[1];
      const el = id ? document.getElementById(id) : null;
      return el ? { a, el } : null;
    })
    .filter(Boolean);
  if (spyTargets.length) {
    let spyTicking = false;
    const updateActive = () => {
      spyTicking = false;
      const line = window.scrollY + Math.round(window.innerHeight * 0.32);
      let current = null;
      for (const t of spyTargets) {
        if (t.el.getBoundingClientRect().top + window.scrollY <= line) current = t;
      }
      navLinks.forEach((a) => {
        a.classList.remove("is-active");
        a.removeAttribute("aria-current");
      });
      if (current) {
        current.a.classList.add("is-active");
        current.a.setAttribute("aria-current", "true");
      }
    };
    const onSpy = () => {
      if (!spyTicking) { spyTicking = true; requestAnimationFrame(updateActive); }
    };
    window.addEventListener("scroll", onSpy, { passive: true });
    window.addEventListener("resize", onSpy, { passive: true });
    updateActive();
  }

  /* ---------------- 液态玻璃：布局/字体稳定后重建位移贴图 ---------------- */
  const refreshGlass = () => {
    if (window.LiquidGlass && typeof window.LiquidGlass.refresh === "function") {
      try { window.LiquidGlass.refresh(); } catch (_) { /* 忽略 */ }
    }
  };
  if (document.readyState === "complete") refreshGlass();
  else window.addEventListener("load", refreshGlass);
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(refreshGlass).catch(() => {});
  }
})();
