// =====================================================================
//  PLINKO — papan pasak segitiga, bola memantul kiri/kanan di tiap pasak
//  lalu jatuh ke salah satu kantong hadiah di bawah.
//
//  Dibuat SULIT: pasak mendorong bola kembali ke tengah (CENTER_PULL), jadi
//  kantong tengah (rugi) paling sering kena dan kantong tepi (hadiah besar)
//  hampir mustahil. Hasil simulasi 2 juta bola:
//     kembali modal ke atas (>1x) ≈ 5%   |   4x ke atas ≈ 0,6%   |   18x ≈ 0,02%
//  Rata-rata uang kembali ≈ 39% dari taruhan.
// =====================================================================
(() => {
    const canvas = document.getElementById("plinkoCanvas");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const dropBtn = document.getElementById("dropPlinkoBtn");
    const messageEl = document.getElementById("plinkoMessage");
    const historyEl = document.getElementById("plinkoHistory");
    const betInput = document.getElementById("plinkoBet");

    // ---- Pengaturan ----
    const ROWS = 10;
    const MULTS = [18, 4, 1.5, 0.5, 0.3, 0.2, 0.3, 0.5, 1.5, 4, 18]; // ROWS + 1 kantong
    const CENTER_PULL = 0.04;   // makin besar makin sulit mendapat hadiah
    const STAGE_MS = 175;       // lama bola dari satu pasak ke pasak berikutnya

    // ---- Geometri (koordinat logis, kanvas diskalakan lewat CSS) ----
    const W = 440, H = 420;
    const DX = W / (ROWS + 1);           // jarak antar pasak = lebar kantong
    const CX = W / 2;
    const PEG_TOP = 58, ROW_GAP = 30;
    const PEG_R = 4.5, BALL_R = 8.5;
    const BUCKET_TOP = PEG_TOP + (ROWS - 1) * ROW_GAP + 34;
    const BUCKET_H = 40;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    ctx.scale(dpr, dpr);

    const pegX = (row, idx) => CX + (idx - row / 2) * DX;
    const pegY = (row) => PEG_TOP + row * ROW_GAP;
    const bucketX = (k) => CX + (k - ROWS / 2) * DX;

    function bucketColor(k) {
        const edge = Math.abs(k - ROWS / 2) / (ROWS / 2); // 0 tengah .. 1 tepi
        if (MULTS[k] >= 4) return edge > 0.9 ? "#ff3d5a" : "#ff7a3d";
        if (MULTS[k] >= 1) return "#ffb62e";
        return `hsl(38, ${20 + edge * 25}%, ${24 + edge * 8}%)`;
    }
    const multLabel = (m) => `${m}x`;

    // ---- Menentukan jalur bola (dipengaruhi Luck Multiplier) ----
    function rollPath() {
        const luck = typeof window.luckMultiplier === "number" ? window.luckMultiplier : 1;
        const path = [];
        let rights = 0;
        const goEdgeDir = Math.random() < 0.5;
        const edgeBoost = luck > 1 ? Math.min(0.45, (luck - 1) * 0.045) : 0;
        const pull = luck < 1 ? CENTER_PULL * (1 + (1 - luck)) : Math.max(0, CENTER_PULL - (luck - 1) * 0.008);
        for (let i = 0; i < ROWS; i++) {
            const dev = rights - i / 2;
            let pRight = Math.min(0.85, Math.max(0.15, 0.5 - pull * dev));
            if (edgeBoost > 0) {
                pRight = goEdgeDir ? Math.min(0.95, pRight + edgeBoost) : Math.max(0.05, pRight - edgeBoost);
            }
            const right = Math.random() < pRight;
            path.push(right);
            if (right) rights++;
        }
        return path;
    }

    // ---- Animasi ----
    let anim = null;          // { path, stage, t, waypoints, bucket, done }
    let flash = null;         // { bucket, t }
    const history = [];

    function buildWaypoints(path) {
        const pts = [{ x: CX, y: 24, row: -1 }]; // posisi bola di atas papan
        let rights = 0;
        for (let i = 0; i < ROWS; i++) {
            pts.push({ x: pegX(i, rights), y: pegY(i) - PEG_R - BALL_R, row: i });
            if (path[i]) rights++;
        }
        const bucket = rights;
        pts.push({ x: bucketX(bucket), y: BUCKET_TOP + BUCKET_H * 0.52, row: ROWS });
        return { pts, bucket };
    }

    function ballPosition(a) {
        const from = a.pts[a.stage];
        const to = a.pts[a.stage + 1];
        const t = Math.min(1, a.t);
        const dy = to.y - from.y;
        const ease = 1 - (1 - t) * (1 - t);
        const bounce = from.row < 0 ? 0 : Math.min(10, ROW_GAP * 0.3);
        return {
            x: from.x + (to.x - from.x) * ease,
            y: from.y + dy * t * t * 0.55 + dy * t * 0.45 - bounce * 4 * t * (1 - t)
        };
    }

    // ---- Menggambar ----
    function drawBoard(ball) {
        // latar
        const bg = ctx.createLinearGradient(0, 0, 0, H);
        bg.addColorStop(0, "#101a33");
        bg.addColorStop(1, "#0a1020");
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, W, H);

        // pasak
        for (let r = 0; r < ROWS; r++) {
            for (let i = 0; i <= r; i++) {
                const x = pegX(r, i), y = pegY(r);
                ctx.beginPath();
                ctx.arc(x, y, PEG_R, 0, Math.PI * 2);
                ctx.fillStyle = "#cfd8e8";
                ctx.fill();
                ctx.beginPath();
                ctx.arc(x - 1.2, y - 1.4, PEG_R * 0.45, 0, Math.PI * 2);
                ctx.fillStyle = "rgba(255,255,255,0.65)";
                ctx.fill();
            }
        }

        // kantong
        const bw = DX - 4;
        for (let k = 0; k <= ROWS; k++) {
            const x = bucketX(k) - bw / 2;
            let y = BUCKET_TOP;
            const lit = flash && flash.bucket === k;
            if (lit) y += Math.sin(Math.min(1, flash.t) * Math.PI) * 5;

            ctx.fillStyle = bucketColor(k);
            roundRect(x, y, bw, BUCKET_H, 7);
            ctx.fill();
            if (lit) {
                ctx.strokeStyle = "#fff";
                ctx.lineWidth = 2;
                roundRect(x, y, bw, BUCKET_H, 7);
                ctx.stroke();
            }
            ctx.fillStyle = MULTS[k] >= 1 ? "#2a1400" : "#e8dcb8";
            ctx.font = `bold ${MULTS[k] >= 10 ? 12 : 13}px "Segoe UI", Arial, sans-serif`;
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(multLabel(MULTS[k]), x + bw / 2, y + BUCKET_H / 2);
        }

        // bola
        if (ball) {
            ctx.beginPath();
            ctx.ellipse(ball.x + 2, ball.y + 5, BALL_R * 0.9, BALL_R * 0.45, 0, 0, Math.PI * 2);
            ctx.fillStyle = "rgba(0,0,0,0.25)";
            ctx.fill();

            const g = ctx.createRadialGradient(ball.x - 3, ball.y - 3, 1, ball.x, ball.y, BALL_R);
            g.addColorStop(0, "#ffffff");
            g.addColorStop(0.6, "#ffd54f");
            g.addColorStop(1, "#ff9800");
            ctx.beginPath();
            ctx.arc(ball.x, ball.y, BALL_R, 0, Math.PI * 2);
            ctx.fillStyle = g;
            ctx.fill();
        } else if (!anim) {
            // bola siap di atas
            drawIdleBall();
        }
    }

    function drawIdleBall() {
        const x = CX, y = 24;
        const g = ctx.createRadialGradient(x - 3, y - 3, 1, x, y, BALL_R);
        g.addColorStop(0, "#ffffff");
        g.addColorStop(0.6, "#ffd54f");
        g.addColorStop(1, "#ff9800");
        ctx.beginPath();
        ctx.arc(x, y, BALL_R, 0, Math.PI * 2);
        ctx.fillStyle = g;
        ctx.fill();
    }

    function roundRect(x, y, w, h, r) {
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.arcTo(x + w, y, x + w, y + h, r);
        ctx.arcTo(x + w, y + h, x, y + h, r);
        ctx.arcTo(x, y + h, x, y, r);
        ctx.arcTo(x, y, x + w, y, r);
        ctx.closePath();
    }

    // ---- Hasil ----
    function setMessage(text, kind) {
        messageEl.textContent = text;
        messageEl.className = "message" + (kind ? " " + kind : "");
    }

    function addHistory(mult) {
        history.unshift(mult);
        if (history.length > 8) history.pop();
        historyEl.innerHTML = history.map(m =>
            `<span class="plinko-chip ${m >= 4 ? "big" : m > 1 ? "win" : m >= 1 ? "even" : "lose"}">${m}x</span>`
        ).join("");
    }

    function finish(bucket, bet) {
        const mult = MULTS[bucket];
        const payout = Math.round(bet * mult);
        const en = window.I18N && window.I18N.isEn();
        if (!cheatUnlimitedMoney && !cheatUnlimitedDebt) balance += payout;
        addHistory(mult);

        if (mult >= 1.5) {
            setMessage(en
                ? `Pocket ${mult}x! Won +$${payout - bet} (returned $${payout}).`
                : `Kantong ${mult}x! Menang +$${payout - bet} (kembali $${payout}).`, "win");
            GameAudio.win();
            if (mult >= 4) {
                unlockBadge("big_win");
                unlockBadge("plinko_edge");
                if (window.checkLuckEasterEgg) window.checkLuckEasterEgg(true);
            }
        } else if (mult >= 1) {
            setMessage(en ? `Pocket ${mult}x. Returned $${payout}.` : `Kantong ${mult}x. Balik modal $${payout}.`, "");
        } else {
            setMessage(en
                ? `Pocket ${mult}x. Returned $${payout}, net loss -$${bet - payout}.`
                : `Kantong ${mult}x. Kembali $${payout}, rugi bersih -$${bet - payout}.`, "lose");
            GameAudio.lose();
        }

        isPlaying = false;
        dropBtn.disabled = false;
        updateBalanceUI();
    }

    let lastFrame = 0;
    function frame(ts) {
        const dt = Math.min(48, ts - (lastFrame || ts));
        lastFrame = ts;
        const paused = window.isGamePaused ? window.isGamePaused() : isDramaPlaying;

        if (anim) {
            if (!paused) {
                anim.t += dt / anim.stageMs;
                while (anim.t >= 1 && anim.stage < anim.pts.length - 1) {
                    anim.t -= 1;
                    anim.stage++;
                    if (anim.stage < anim.pts.length - 1) GameAudio.pegHit(anim.pts[anim.stage].row);
                    anim.stageMs = STAGE_MS * (0.9 + Math.random() * 0.25);
                }
            }
            if (anim.stage >= anim.pts.length - 1) {
                const done = anim;
                anim = null;
                flash = { bucket: done.bucket, t: 0 };
                drawBoard({ x: done.pts[done.pts.length - 1].x, y: done.pts[done.pts.length - 1].y });
                finish(done.bucket, done.bet);
            } else {
                drawBoard(ballPosition(anim));
            }
        } else if (flash) {
            flash.t += dt / 700;
            drawBoard(null);
            if (flash.t >= 1) flash = null;
        }
        requestAnimationFrame(frame);
    }

    // ---- Tombol ----
    dropBtn.addEventListener("click", () => {
        const paused = window.isGamePaused ? window.isGamePaused() : isDramaPlaying;
        if (!isLoggedIn || isPlaying || paused) return;
        const bet = clampBet(betInput.value, 5);
        betInput.value = bet;

        isPlaying = true;
        dropBtn.disabled = true;
        if (!cheatUnlimitedMoney && !cheatUnlimitedDebt) balance -= bet;
        updateBalanceUI();
        setMessage((window.I18N && window.I18N.isEn()) ? "Ball dropping…" : "Bola jatuh…", "");
        flash = null;

        // Cheat LUCKIESTMANALIVE: bola selalu masuk kantong tepi (hadiah terbesar)
        // Cheat UNLUCKYLOL: bola selalu masuk kantong tengah (0.2x)
        let path;
        if (cheatAlwaysWin) {
            const goRight = Math.random() < 0.5;
            path = Array(ROWS).fill(goRight);
        } else if (cheatUnlucky) {
            path = Array.from({ length: ROWS }, (_, i) => i % 2 === 0);
        } else {
            path = rollPath();
        }
        const { pts, bucket } = buildWaypoints(path);
        anim = { pts, bucket, bet, stage: 0, t: 0, stageMs: STAGE_MS * 1.5 };
    });

    // Gambar awal + mulai loop
    drawBoard(null);
    requestAnimationFrame(frame);
})();
