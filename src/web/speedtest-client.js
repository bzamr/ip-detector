/*
 * Speed test client engine — never bundled, never served as a file.
 * speedtest.tsx imports this source with `?raw` and inlines it into the
 * /speedtest page as a plain <script>, keeping the worker asset-free.
 *
 * Endpoints (see ../speedtest.ts):
 *   GET  /speedtest/latency            minimal JSON, timed for ping/jitter
 *   GET  /speedtest/download?bytes=N   streams N bytes of random data
 *   POST /speedtest/upload             counts and discards the request body
 *
 * Measurement protocol:
 *   1. latency — one warm-up fetch, then 12 timed probes; ping is the
 *      minimum, jitter the mean absolute difference between neighbours
 *   2. download — one stream ramps for 1.5 s, then 6 run in parallel for
 *      a 10 s window; the final figure counts only post-ramp bytes
 *   3. upload — symmetric, with POST payloads resized to ~1.25 s of the
 *      estimated throughput so slow links still complete requests
 */
(() => {
	"use strict";

	// ---- tuning -----------------------------------------------------------
	const PING_SAMPLES = 12; // latency probes before the throughput phases
	const TEST_MS = 10000; // duration of each throughput phase
	const RAMP_MS = 1500; // single-stream warm-up before more streams join
	const SAMPLE_MS = 200; // instantaneous throughput sampling interval
	const STREAMS = 6; // parallel connections once the ramp is done
	const DOWNLOAD_BYTES = 1 << 30; // per-stream request; the server clamps
	const UPLOAD_MIN = 256 * 1024; // smallest upload POST
	const UPLOAD_MAX = 32 * 1024 * 1024; // largest upload POST
	const HISTORY_KEY = "ipd.speedtest.history.v1";
	const HISTORY_MAX = 10;

	// Needle position is linear between these marks (Mbps), like a speedometer.
	const SCALE = [0, 1, 5, 10, 25, 50, 100, 250, 500, 1000];

	// ---- dom --------------------------------------------------------------
	const $ = (id) => document.getElementById(id);
	const el = {
		go: $("go"),
		status: $("status"),
		gauge: $("gauge"),
		graph: $("graph"),
		chipPing: $("chip-ping"),
		chipDown: $("chip-down"),
		chipUp: $("chip-up"),
		down: $("r-down"),
		downMb: $("r-down-mb"),
		up: $("r-up"),
		upMb: $("r-up-mb"),
		ping: $("r-ping"),
		jitter: $("r-jitter"),
		results: $("results"),
		verdict: $("verdict"),
		usecases: $("usecases"),
		share: $("share"),
		colo: $("colo"),
		history: $("history"),
		historyBody: $("history-body"),
		historyClear: $("history-clear"),
	};

	// ---- theme colors (kept in sync with app.css tokens) -------------------
	const rootStyle = getComputedStyle(document.documentElement);
	const col = (name) => rootStyle.getPropertyValue(name).trim();
	const C = {
		signal: col("--color-signal"),
		hot: col("--color-hot"),
		telemetry: col("--color-telemetry"),
		fg: col("--color-fg"),
		dead: col("--color-dead"),
		frame: col("--color-frame"),
		frameMax: col("--color-frame-max"),
	};
	const MONO = "ui-monospace, Menlo, Consolas, monospace";

	// ---- helpers ----------------------------------------------------------
	const fmt = (v) => (v == null ? "—" : v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2));
	const round2 = (v) => Math.round(v * 100) / 100;
	const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
	const niceCeil = (v) => {
		for (const s of [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 5000]) {
			if (v <= s) return s;
		}
		return Math.ceil(v / 10000) * 10000;
	};
	const ago = (ts) => {
		const d = Date.now() - ts;
		if (d < 60000) return "just now";
		if (d < 3600000) return `${Math.floor(d / 60000)}m ago`;
		if (d < 86400000) return `${Math.floor(d / 3600000)}h ago`;
		return new Date(ts).toISOString().slice(0, 10);
	};

	const setVal = (node, v) => {
		node.textContent = v == null ? "—" : fmt(v);
		node.classList.toggle("text-dead", v == null);
		node.classList.toggle("text-signal", v != null);
	};

	const setChip = (phase) => {
		el.chipPing.classList.toggle("chip-on", phase === "ping");
		el.chipDown.classList.toggle("chip-on", phase === "down");
		el.chipUp.classList.toggle("chip-on", phase === "up");
	};

	// ---- gauge ------------------------------------------------------------
	const gauge = { current: 0, target: 0, peak: 0, value: "—", unit: "ready" };
	const readout = (value, unit) => {
		gauge.value = value;
		gauge.unit = unit;
	};

	const A0 = Math.PI * 0.75; // needle sweep: 135° → 405° (over the top)
	const SWEEP = Math.PI * 1.5;

	const fracOf = (v) => {
		if (!(v > 0)) return 0;
		if (v >= SCALE[SCALE.length - 1]) return 1;
		for (let i = 1; i < SCALE.length; i++) {
			if (v <= SCALE[i]) {
				const seg = (v - SCALE[i - 1]) / (SCALE[i] - SCALE[i - 1]);
				return (i - 1 + seg) / (SCALE.length - 1);
			}
		}
		return 1;
	};

	function drawGauge() {
		const c = el.gauge;
		const dpr = window.devicePixelRatio || 1;
		const size = c.clientWidth;
		if (!size) return;
		const px = Math.round(size * dpr);
		if (c.width !== px) {
			c.width = px;
			c.height = px;
		}
		const ctx = c.getContext("2d");
		ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
		ctx.clearRect(0, 0, size, size);

		const cx = size / 2;
		const cy = size * 0.58;
		const r = size * 0.36;

		ctx.lineCap = "round";

		// base arc
		ctx.beginPath();
		ctx.arc(cx, cy, r, A0, A0 + SWEEP);
		ctx.strokeStyle = C.frame;
		ctx.lineWidth = Math.max(2, size * 0.012);
		ctx.stroke();

		// progress arc up to the needle
		const f = fracOf(gauge.current);
		if (f > 0.002) {
			ctx.beginPath();
			ctx.arc(cx, cy, r, A0, A0 + SWEEP * f);
			ctx.strokeStyle = C.signal;
			ctx.lineWidth = Math.max(3, size * 0.02);
			ctx.shadowColor = C.signal;
			ctx.shadowBlur = size * 0.05;
			ctx.stroke();
			ctx.shadowBlur = 0;
		}

		// ticks + labels
		ctx.font = `${Math.round(size * 0.05)}px ${MONO}`;
		ctx.textAlign = "center";
		ctx.textBaseline = "middle";
		for (let i = 0; i < SCALE.length; i++) {
			const a = A0 + (SWEEP * i) / (SCALE.length - 1);
			const c1 = Math.cos(a);
			const s1 = Math.sin(a);
			ctx.beginPath();
			ctx.moveTo(cx + c1 * (r + 4), cy + s1 * (r + 4));
			ctx.lineTo(cx + c1 * (r + 11), cy + s1 * (r + 11));
			ctx.strokeStyle = C.frameMax;
			ctx.lineWidth = 1.5;
			ctx.stroke();
			ctx.fillStyle = C.telemetry;
			ctx.fillText(String(SCALE[i]), cx + c1 * (r - 17), cy + s1 * (r - 17));
		}

		// peak marker
		if (gauge.peak > 0) {
			const pa = A0 + SWEEP * fracOf(gauge.peak);
			ctx.beginPath();
			ctx.moveTo(cx + Math.cos(pa) * (r - 6), cy + Math.sin(pa) * (r - 6));
			ctx.lineTo(cx + Math.cos(pa) * (r + 12), cy + Math.sin(pa) * (r + 12));
			ctx.strokeStyle = C.telemetry;
			ctx.lineWidth = 2;
			ctx.lineCap = "butt";
			ctx.stroke();
			ctx.lineCap = "round";
		}

		// needle + hub
		const na = A0 + SWEEP * f;
		ctx.beginPath();
		ctx.moveTo(cx + Math.cos(na) * r * 0.16, cy + Math.sin(na) * r * 0.16);
		ctx.lineTo(cx + Math.cos(na) * r * 0.84, cy + Math.sin(na) * r * 0.84);
		ctx.strokeStyle = C.fg;
		ctx.lineWidth = 2.5;
		ctx.stroke();
		ctx.beginPath();
		ctx.arc(cx, cy, 4, 0, Math.PI * 2);
		ctx.fillStyle = C.fg;
		ctx.fill();

		// digital readout
		ctx.fillStyle = C.signal;
		ctx.font = `600 ${Math.round(size * 0.12)}px ${MONO}`;
		ctx.fillText(gauge.value, cx, cy + r * 0.52);
		ctx.fillStyle = C.dead;
		ctx.font = `${Math.round(size * 0.045)}px ${MONO}`;
		ctx.fillText(gauge.unit, cx, cy + r * 0.74);
	}

	(function loop() {
		gauge.current += (gauge.target - gauge.current) * 0.14;
		if (Math.abs(gauge.target - gauge.current) < 0.01) gauge.current = gauge.target;
		drawGauge();
		requestAnimationFrame(loop);
	})();

	// ---- throughput graph --------------------------------------------------
	const samples = []; // { x: seconds since download start, v: Mbps, phase }
	let testStart = null;

	function drawGraph() {
		const c = el.graph;
		const dpr = window.devicePixelRatio || 1;
		const w = c.clientWidth;
		const h = c.clientHeight;
		if (!w || !h) return;
		if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) {
			c.width = Math.round(w * dpr);
			c.height = Math.round(h * dpr);
		}
		const ctx = c.getContext("2d");
		ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
		ctx.clearRect(0, 0, w, h);

		const padL = 44;
		const padR = 10;
		const padT = 8;
		const padB = 16;
		const iw = w - padL - padR;
		const ih = h - padT - padB;

		let maxV = 10;
		for (const s2 of samples) if (s2.v > maxV) maxV = s2.v;
		maxV = niceCeil(maxV * 1.05);

		ctx.strokeStyle = C.frame;
		ctx.lineWidth = 1;
		ctx.strokeRect(padL + 0.5, padT + 0.5, iw - 1, ih - 1);
		ctx.beginPath();
		ctx.moveTo(padL, padT + 0.5);
		ctx.lineTo(padL + iw, padT + 0.5);
		ctx.stroke();

		ctx.font = `10px ${MONO}`;
		ctx.fillStyle = C.dead;
		ctx.textAlign = "right";
		ctx.textBaseline = "middle";
		ctx.fillText(String(maxV), padL - 6, padT + 2);
		ctx.fillText("0", padL - 6, padT + ih);

		const span = Math.max(20, testStart ? (performance.now() - testStart) / 1000 : 1);
		const xOf = (sec) => padL + (sec / span) * iw;

		// divider between the download and upload windows
		if (testStart && span > TEST_MS / 1000 + 0.5) {
			const xd = xOf(TEST_MS / 1000);
			ctx.setLineDash([3, 4]);
			ctx.beginPath();
			ctx.moveTo(xd + 0.5, padT);
			ctx.lineTo(xd + 0.5, padT + ih);
			ctx.stroke();
			ctx.setLineDash([]);
			ctx.textAlign = "center";
			ctx.textBaseline = "alphabetic";
			ctx.fillStyle = C.dead;
			ctx.fillText("down", xOf(TEST_MS / 2000), h - 4);
			ctx.fillText("up", xOf(TEST_MS / 1000 + (span - TEST_MS / 1000) / 2), h - 4);
		}

		const series = (phase, color) => {
			ctx.beginPath();
			let started = false;
			for (const s2 of samples) {
				if (s2.phase !== phase) continue;
				const x = xOf(s2.x);
				const y = padT + ih - (s2.v / maxV) * ih;
				if (started) ctx.lineTo(x, y);
				else {
					ctx.moveTo(x, y);
					started = true;
				}
			}
			if (started) {
				ctx.strokeStyle = color;
				ctx.lineWidth = 1.5;
				ctx.shadowColor = color;
				ctx.shadowBlur = 5;
				ctx.stroke();
				ctx.shadowBlur = 0;
			}
		};
		series("down", C.signal);
		series("up", C.hot);
	}

	window.addEventListener("resize", drawGraph);

	// ---- session ----------------------------------------------------------
	let s = null; // active session, null when idle
	let lastResult = null; // last completed test, for the share button

	const track = (ac) => {
		s.controllers.add(ac);
		return ac;
	};
	const untrack = (ac) => {
		s.controllers.delete(ac);
	};
	const abortAll = () => {
		for (const ac of s.controllers) {
			try {
				ac.abort();
			} catch {}
		}
		s.controllers.clear();
	};
	const stop = () => {
		if (!s) return;
		s.aborted = true;
		for (const ac of s.controllers) {
			try {
				ac.abort();
			} catch {}
		}
	};

	async function timedLatency(ac) {
		const t0 = performance.now();
		const res = await fetch("/speedtest/latency", { signal: ac.signal });
		if (!res.ok) throw new Error(`latency endpoint returned ${res.status}`);
		await res.arrayBuffer();
		return performance.now() - t0;
	}

	// ---- phase 1: latency --------------------------------------------------
	async function pingPhase() {
		setChip("ping");
		readout("—", "ping");
		el.status.textContent = "Measuring latency…";

		// warm-up: absorbs connection setup so samples measure pure RTT
		let ac = track(new AbortController());
		try {
			await timedLatency(ac);
		} finally {
			untrack(ac);
		}

		const pings = [];
		for (let i = 0; i < PING_SAMPLES; i++) {
			ac = track(new AbortController());
			let ms;
			try {
				ms = await timedLatency(ac);
			} finally {
				untrack(ac);
			}
			if (s.aborted) break;
			pings.push(ms);
			setVal(el.ping, Math.min(...pings));
			if (pings.length > 1) {
				let d = 0;
				for (let k = 1; k < pings.length; k++) d += Math.abs(pings[k] - pings[k - 1]);
				setVal(el.jitter, d / (pings.length - 1));
			}
			readout(Math.min(...pings).toFixed(0), "ms ping");
			el.status.textContent = `Measuring latency… ${i + 1}/${PING_SAMPLES}`;
		}
		if (pings.length < 3) throw new Error("latency measurement failed");

		let jitter = 0;
		for (let k = 1; k < pings.length; k++) jitter += Math.abs(pings[k] - pings[k - 1]);
		return { ping: Math.min(...pings), jitter: jitter / (pings.length - 1) };
	}

	// Final figure for a throughput phase: normally the whole stable window
	// (post-ramp), but on links with a slow start fall back to the second
	// half so the reported speed matches the sustained rate.
	function finalFrom(meta, midBytes, midT, deadline) {
		let ms = TEST_MS - RAMP_MS;
		let bytes = meta.stableBytes;
		if (midBytes !== null && deadline - midT >= 3000) {
			ms = deadline - midT;
			bytes = meta.stableBytes - midBytes;
		}
		return (bytes * 8) / (ms * 1000);
	}

	// ---- phase 2: download -------------------------------------------------
	async function downStream(meta, done) {
		while (!s.aborted && !done.value) {
			const ac = track(new AbortController());
			try {
				const res = await fetch(`/speedtest/download?bytes=${DOWNLOAD_BYTES}`, { signal: ac.signal });
				if (!res.ok) throw new Error(`download endpoint returned ${res.status}`);
				const reader = res.body.getReader();
				for (;;) {
					const { done: chunkDone, value } = await reader.read();
					if (chunkDone) break;
					const n = value.byteLength;
					meta.bytes += n;
					if (meta.stableOn) meta.stableBytes += n;
				}
			} catch (err) {
				if (!s.aborted && !done.value) throw err;
				break; // deadline or user abort — the normal way out
			} finally {
				untrack(ac);
			}
		}
	}

	async function downPhase() {
		setChip("down");
		readout("—", "Mbps down");
		el.status.textContent = "Measuring download — warming up…";

		const meta = { bytes: 0, stableBytes: 0, stableOn: false };
		const done = { value: false };
		const streams = [downStream(meta, done)];

		if (testStart == null) testStart = performance.now();
		const startT = testStart;
		for (let t = 0; t < RAMP_MS && !s.aborted && !done.value; t += 100) await sleep(100);
		if (s.aborted || done.value) return null;

		meta.stableOn = true;
		const stableStart = performance.now();
		for (let i = 1; i < STREAMS; i++) streams.push(downStream(meta, done));

		const deadline = startT + TEST_MS;
		let lastT = performance.now();
		let lastB = meta.bytes;
		let ema = 0;
		let midBytes = null; // stable-byte snapshot at the window's midpoint
		let midT = null;
		while (!s.aborted && performance.now() < deadline) {
			await sleep(SAMPLE_MS);
			const now = performance.now();
			const inst = ((meta.bytes - lastB) * 8) / ((now - lastT) * 1000); // Mbps
			lastB = meta.bytes;
			lastT = now;
			if (midBytes === null && now - stableStart >= (TEST_MS - RAMP_MS) / 2) {
				midBytes = meta.stableBytes;
				midT = now;
			}
			if (inst > 0) {
				ema = ema ? ema * 0.55 + inst * 0.45 : inst;
				if (ema > gauge.peak) gauge.peak = ema;
				gauge.target = ema;
				readout(fmt(ema), "Mbps down");
				setVal(el.down, ema);
				el.downMb.textContent = `${(ema / 8).toFixed(1)} MB/s`;
				samples.push({ x: (now - testStart) / 1000, v: inst, phase: "down" });
				drawGraph();
			}
		}

		done.value = true;
		abortAll();
		await Promise.allSettled(streams);
		if (s.aborted) return null;
		// final figure excludes the single-stream ramp window; on links with
		// a slow start it measures only the second half of the window
		return finalFrom(meta, midBytes, midT, deadline);
	}

	// ---- phase 3: upload ---------------------------------------------------
	async function upStream(meta, done, sizeOf, payload) {
		while (!s.aborted && !done.value) {
			const ac = track(new AbortController());
			try {
				const res = await fetch("/speedtest/upload", {
					method: "POST",
					body: payload(sizeOf()),
					signal: ac.signal,
				});
				if (!res.ok) throw new Error(`upload endpoint returned ${res.status}`);
				const reply = await res.json();
				const n = typeof reply.bytes === "number" ? reply.bytes : 0;
				meta.bytes += n;
				if (meta.stableOn) meta.stableBytes += n;
			} catch (err) {
				if (!s.aborted && !done.value) throw err;
				break;
			} finally {
				untrack(ac);
			}
		}
	}

	async function upPhase() {
		setChip("up");
		readout("—", "Mbps up");
		el.status.textContent = "Measuring upload — warming up…";

		// One 32 MiB random buffer per test; every POST reuses a Blob view of
		// it, sized to ~1.25 s of the estimated throughput (1 Mbps = 156250
		// bytes per 1.25 s) so even slow links complete requests in-window.
		const buf = new Uint8Array(UPLOAD_MAX);
		for (let off = 0; off < UPLOAD_MAX; off += 65536) {
			crypto.getRandomValues(buf.subarray(off, off + 65536));
		}
		let blobCache = {};
		const payload = (n) => {
			let b = blobCache[n];
			if (!b) {
				if (Object.keys(blobCache).length >= 4) blobCache = {};
				b = blobCache[n] = new Blob([buf.subarray(0, n)], { type: "application/octet-stream" });
			}
			return b;
		};

		const meta = { bytes: 0, stableBytes: 0, stableOn: false };
		const done = { value: false };
		let chunk = 1024 * 1024; // first guess, resized from live estimates
		const streams = [upStream(meta, done, () => chunk, payload)];

		const startT = performance.now();
		for (let t = 0; t < RAMP_MS && !s.aborted && !done.value; t += 100) await sleep(100);
		if (s.aborted || done.value) return null;

		meta.stableOn = true;
		const stableStart = performance.now();
		for (let i = 1; i < STREAMS; i++) streams.push(upStream(meta, done, () => chunk, payload));

		const deadline = startT + TEST_MS;
		let lastT = performance.now();
		let lastB = meta.bytes;
		let ema = 0;
		let est = 0;
		let midBytes = null;
		let midT = null;
		while (!s.aborted && performance.now() < deadline) {
			await sleep(SAMPLE_MS);
			const now = performance.now();
			const inst = ((meta.bytes - lastB) * 8) / ((now - lastT) * 1000);
			lastB = meta.bytes;
			lastT = now;
			if (midBytes === null && now - stableStart >= (TEST_MS - RAMP_MS) / 2) {
				midBytes = meta.stableBytes;
				midT = now;
			}
			if (inst > 0) {
				ema = ema ? ema * 0.55 + inst * 0.45 : inst;
				est = est ? est * 0.6 + inst * 0.4 : inst;
				if (ema > gauge.peak) gauge.peak = ema;
				gauge.target = ema;
				readout(fmt(ema), "Mbps up");
				setVal(el.up, ema);
				el.upMb.textContent = `${(ema / 8).toFixed(1)} MB/s`;
				samples.push({ x: (now - testStart) / 1000, v: inst, phase: "up" });
				drawGraph();
			}
			if (est > 0) {
				const n = Math.round((est * 156250) / UPLOAD_MIN) * UPLOAD_MIN;
				chunk = Math.max(UPLOAD_MIN, Math.min(UPLOAD_MAX, n));
			}
		}

		done.value = true;
		abortAll();
		await Promise.allSettled(streams);
		if (s.aborted) return null;
		return finalFrom(meta, midBytes, midT, deadline);
	}

	// ---- verdict -----------------------------------------------------------
	const verdictFor = (d) =>
		d >= 100
			? "Excellent — gigabit-class connection"
			: d >= 50
				? "Great — heavy 4K and large transfers"
				: d >= 25
					? "Good — comfortable 4K streaming"
					: d >= 10
						? "Fair — solid HD streaming"
						: d >= 3
							? "Basic — SD streaming only"
							: "Struggling — below broadband speed";

	const useCases = (d, u, p, j) => [
		["SD video", d >= 3],
		["HD video", d >= 8],
		["4K video", d >= 25],
		["Large transfers", d >= 100],
		["Video calls", u >= 2 && p < 100],
		["Online gaming", p < 80 && j < 30],
	];

	function finish(lat) {
		lastResult = { down: s.down, up: s.up, ping: lat.ping, jitter: lat.jitter };
		el.verdict.textContent = verdictFor(s.down);
		const list = el.usecases;
		list.innerHTML = "";
		for (const [label, ok] of useCases(s.down, s.up, lat.ping, lat.jitter)) {
			const li = document.createElement("li");
			li.className = ok ? "use-ok" : "use-no";
			li.textContent = label;
			list.appendChild(li);
		}
		el.results.hidden = false;
		el.status.textContent = `Done — tested against ${el.colo ? el.colo.textContent : "the nearest edge"}.`;
		const entry = {
			ts: Date.now(),
			down: round2(s.down),
			up: round2(s.up),
			ping: Math.round(lat.ping * 10) / 10,
			jitter: Math.round(lat.jitter * 10) / 10,
		};
		const arr = loadHistory();
		arr.unshift(entry);
		saveHistory(arr.slice(0, HISTORY_MAX));
	}

	// ---- history -----------------------------------------------------------
	function loadHistory() {
		try {
			const arr = JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]");
			return Array.isArray(arr) ? arr : [];
		} catch {
			return [];
		}
	}
	function saveHistory(arr) {
		try {
			localStorage.setItem(HISTORY_KEY, JSON.stringify(arr));
		} catch {}
		renderHistory();
	}
	function renderHistory() {
		const arr = loadHistory();
		el.history.hidden = arr.length === 0;
		el.historyBody.innerHTML = "";
		for (const e of arr) {
			const tr = document.createElement("tr");
			tr.className = "border-b border-dashed border-wire last:border-b-0";
			const cells = [ago(e.ts), fmt(e.down), fmt(e.up), fmt(e.ping), fmt(e.jitter)];
			for (let i = 0; i < cells.length; i++) {
				const td = document.createElement("td");
				td.textContent = cells[i];
				td.className = i === 0 ? "py-1.5 text-left" : "py-1.5 text-right text-telemetry";
				tr.appendChild(td);
			}
			el.historyBody.appendChild(tr);
		}
	}

	// ---- wiring ------------------------------------------------------------
	function resetUI() {
		samples.length = 0;
		testStart = null;
		gauge.target = 0;
		gauge.peak = 0;
		readout("—", "ready");
		setChip(null);
		setVal(el.down, null);
		setVal(el.up, null);
		setVal(el.ping, null);
		setVal(el.jitter, null);
		el.downMb.textContent = "";
		el.upMb.textContent = "";
		el.results.hidden = true;
		el.status.textContent = "Ready — the test runs about 25 seconds.";
		drawGraph();
	}

	// Pin a phase's card and gauge to its final computed figure, so what the
	// user sees matches what gets stored in history and the share payload.
	const setFinal = (kind, v) => {
		gauge.target = v;
		readout(fmt(v), kind === "down" ? "Mbps down" : "Mbps up");
		if (kind === "down") {
			setVal(el.down, v);
			el.downMb.textContent = `${(v / 8).toFixed(1)} MB/s`;
		} else {
			setVal(el.up, v);
			el.upMb.textContent = `${(v / 8).toFixed(1)} MB/s`;
		}
	};

	async function run() {
		s = { aborted: false, controllers: new Set() };
		resetUI();
		el.go.textContent = "Stop";
		let lat = null;
		try {
			lat = await pingPhase();
			if (!s.aborted) s.down = await downPhase();
			if (s.down != null && !s.aborted) setFinal("down", s.down);
			if (!s.aborted) s.up = await upPhase();
			if (s.up != null && !s.aborted) setFinal("up", s.up);
			if (!s.aborted && lat && s.down != null && s.up != null) finish(lat);
		} catch (err) {
			if (!s.aborted) {
				el.status.textContent = `Test failed — ${(err && err.message) || "network error"}`;
			}
		}
		if (s.aborted) el.status.textContent = "Stopped.";
		abortAll();
		s = null;
		el.go.textContent = "Run again";
	}

	el.go.addEventListener("click", () => {
		if (s) stop();
		else run();
	});

	el.historyClear.addEventListener("click", () => {
		try {
			localStorage.removeItem(HISTORY_KEY);
		} catch {}
		renderHistory();
	});

	el.share.addEventListener("click", () => {
		if (!lastResult) return;
		const payload = {
			downloadMbps: round2(lastResult.down),
			uploadMbps: round2(lastResult.up),
			pingMs: Math.round(lastResult.ping * 10) / 10,
			jitterMs: Math.round(lastResult.jitter * 10) / 10,
			colo: el.colo ? el.colo.textContent : null,
			testedAt: new Date().toISOString(),
		};
		navigator.clipboard.writeText(JSON.stringify(payload)).then(
			() => {
				el.share.textContent = "Copied!";
				setTimeout(() => {
					el.share.textContent = "Copy results";
				}, 1500);
			},
			() => {
				el.status.textContent = "Clipboard unavailable in this browser.";
			},
		);
	});

	window.addEventListener("resize", drawGauge);

	// ---- go ----------------------------------------------------------------
	resetUI();
	renderHistory();
})();
