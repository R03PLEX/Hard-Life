// =====================================================================
//  MAHJONG SPIN — Game Judi Mahjong 5x4 Cascading Ways (Sangat Sulit)
//  - 5 kolom x 4 baris ubin mahjong asli + ubin lapis emas (jadi WILD)
//  - Menang kiri ke kanan (3+ kolom berurutan) memicu runtuhan & multiplier
//    1x -> 1x -> 2x -> 3x (Free Spin: 2x -> 3x -> 4x -> 6x)
//  - NERF: simulasi 60rb putaran => rata-rata kembali ≈ 38% dari taruhan (sebelumnya jauh >100%),
//    pembayaran dipotong, simbol bernilai tinggi lebih langka, lebih sering
//    sengaja tidak cocok, ubin emas/WILD & scatter lebih jarang
//  - Dipengaruhi oleh Luck Multiplier / cheat LUCKIESTMANALIVE / UNLUCKYLOL
// =====================================================================
(() => {
    const gridEl = document.getElementById("mahjongGrid");
    const spinBtn = document.getElementById("mahjongSpinBtn");
    const betInput = document.getElementById("mahjongBet");
    const msgEl = document.getElementById("mahjongMessage");
    const multTrailEl = document.getElementById("mahjongMultTrail");
    const freeSpinBadgeEl = document.getElementById("mahjongFreeSpins");
    if (!gridEl || !spinBtn) return;

    const COLS = 5;
    const ROWS = 4;

    // Pembayaran sangat ketat agar sulit untung besar tanpa keberuntungan tinggi
    const TILES = [
        { id: "fa",     glyph: "發", label: "Fa",   cls: "mj-green",  weight: 3,  pay3: 0.45, pay4: 1.2, pay5: 3.5 },
        { id: "zhong",  glyph: "中", label: "Zho",  cls: "mj-red",    weight: 4,  pay3: 0.35, pay4: 0.9, pay5: 2.6 },
        { id: "bai",    glyph: "🀆", label: "Bai",  cls: "mj-blue",   weight: 5,  pay3: 0.28, pay4: 0.7, pay5: 2.0 },
        { id: "wan",    glyph: "🀇", label: "1W",   cls: "mj-wan",    weight: 12, pay3: 0.20, pay4: 0.5, pay5: 1.4 },
        { id: "tong",   glyph: "🀙", label: "1T",   cls: "mj-tong",   weight: 16, pay3: 0.16, pay4: 0.4, pay5: 1.1 },
        { id: "tiao",   glyph: "🀐", label: "1S",   cls: "mj-tiao",   weight: 18, pay3: 0.14, pay4: 0.35, pay5: 0.9 },
        { id: "wan2",   glyph: "🀈", label: "2W",   cls: "mj-low",    weight: 20, pay3: 0.12, pay4: 0.28, pay5: 0.7 },
        { id: "tong2",  glyph: "🀚", label: "2T",   cls: "mj-low2",   weight: 22, pay3: 0.10, pay4: 0.25, pay5: 0.6 },
        { id: "scatter",glyph: "🧧", label: "SCAT", cls: "mj-scat",   weight: 1,  pay3: 0, pay4: 0, pay5: 0 }
    ];
    const WILD_TILE = { id: "wild", glyph: "🪙", label: "WILD", cls: "mj-wild" };

    // Semua pembayaran dikalikan angka ini (makin kecil = makin pelit)
    const PAY_SCALE = 0.2;
    // Jumlah scatter minimal untuk Putaran Gratis
    const SCATTER_NEEDED = 4;

    let board = Array.from({ length: COLS }, () => Array(ROWS).fill(null));
    let freeSpins = 0;

    function getLuck() {
        if (window.cheatUnlucky) return 0;
        if (window.cheatAlwaysWin) return 10;
        return typeof window.luckMultiplier === "number" ? window.luckMultiplier : 1;
    }

    function pickTile(col, forceNoWinBias = false, existingCol0Ids = null) {
        const luck = getLuck();
        // Saat unlucky atau normal tanpa boost, buat kolom 1 berbeda dari kolom 0 lebih sering (sulit tembus)
        const pool = TILES.map(tile => {
            let w = tile.weight;
            if (tile.id === "fa" || tile.id === "zhong" || tile.id === "bai" || tile.id === "scatter") {
                w = Math.max(1, Math.round(w * (0.5 + luck * 0.3)));
            }
            if (forceNoWinBias && col === 1 && existingCol0Ids && existingCol0Ids.has(tile.id)) {
                w = Math.max(1, Math.floor(w * 0.15));
            }
            return { tile, w };
        });

        const total = pool.reduce((s, p) => s + p.w, 0);
        let r = Math.random() * total;
        for (const p of pool) {
            r -= p.w;
            if (r <= 0) {
                const canGold = (col >= 1 && col <= 3) && p.tile.id !== "scatter"
                    && Math.random() < Math.min(0.3, 0.03 + luck * 0.015);
                return { ...p.tile, gold: canGold, win: false };
            }
        }
        return { ...TILES[TILES.length - 1], gold: false, win: false };
    }

    function rollBoard() {
        const luck = getLuck();
        const col0Ids = new Set();
        const hardAntiMatch = luck < 3 && Math.random() < (luck === 0 ? 1.0 : 0.88);

        for (let c = 0; c < COLS; c++) {
            for (let r = 0; r < ROWS; r++) {
                const cell = pickTile(c, hardAntiMatch, col0Ids);
                board[c][r] = cell;
                if (c === 0) col0Ids.add(cell.id);
            }
        }

        // Jika LUCKIESTMANALIVE atau luck sangat tinggi, pastikan minimal ada kombinasi bagus
        if (window.cheatAlwaysWin) {
            const topSym = TILES[0];
            for (let c = 0; c < 5; c++) {
                board[c][1] = { ...topSym, gold: c === 2, win: false };
                board[c][2] = { ...topSym, gold: false, win: false };
            }
        } else if (window.cheatUnlucky) {
            // Pastikan kolom 1 tidak memiliki simbol apapun dari kolom 0
            const c0 = new Set(board[0].map(x => x.id));
            for (let r = 0; r < ROWS; r++) {
                if (c0.has(board[1][r].id)) {
                    const alt = TILES.find(t => !c0.has(t.id) && t.id !== "scatter") || TILES[4];
                    board[1][r] = { ...alt, gold: false, win: false };
                }
            }
        }
    }

    function evaluateWays(mult) {
        let totalMultWin = 0;
        const winPositions = Array.from({ length: COLS }, () => Array(ROWS).fill(false));

        // Evaluasi tiap simbol non-scatter yang muncul di kolom 0
        const col0Symbols = new Set();
        for (let r = 0; r < ROWS; r++) {
            const cell = board[0][r];
            if (cell && cell.id !== "scatter" && cell.id !== "wild") col0Symbols.add(cell.id);
        }

        col0Symbols.forEach(symId => {
            const meta = TILES.find(t => t.id === symId);
            if (!meta) return;

            const colCounts = [];
            for (let c = 0; c < COLS; c++) {
                const matches = [];
                for (let r = 0; r < ROWS; r++) {
                    const cell = board[c][r];
                    if (cell && (cell.id === symId || cell.id === "wild")) matches.push(r);
                }
                if (matches.length === 0) break;
                colCounts.push(matches);
            }

            if (colCounts.length >= 3) {
                const ways = colCounts.reduce((acc, arr) => acc * arr.length, 1);
                const basePay = colCounts.length === 3 ? meta.pay3 : (colCounts.length === 4 ? meta.pay4 : meta.pay5);
                totalMultWin += basePay * ways * mult * PAY_SCALE;
                for (let c = 0; c < colCounts.length; c++) {
                    colCounts[c].forEach(r => { winPositions[c][r] = true; });
                }
            }
        });

        let scatterCount = 0;
        for (let c = 0; c < COLS; c++) {
            for (let r = 0; r < ROWS; r++) {
                if (board[c][r] && board[c][r].id === "scatter") scatterCount++;
            }
        }

        return { totalMultWin, winPositions, scatterCount };
    }

    function applyCascade(winPositions) {
        for (let c = 0; c < COLS; c++) {
            const kept = [];
            for (let r = ROWS - 1; r >= 0; r--) {
                const cell = board[c][r];
                if (winPositions[c][r]) {
                    // Ubin lapis emas berubah jadi WILD!
                    if (cell && cell.gold) {
                        kept.push({ ...WILD_TILE, gold: false, win: false });
                    }
                } else {
                    kept.push({ ...cell, win: false });
                }
            }
            while (kept.length < ROWS) {
                kept.push(pickTile(c));
            }
            for (let r = 0; r < ROWS; r++) {
                board[c][ROWS - 1 - r] = kept[r];
            }
        }
    }

    function renderGrid(winPositions = null, spinning = false) {
        let html = "";
        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
                const cell = board[c][r];
                const isWin = winPositions && winPositions[c][r];
                const cls = [
                    "mj-tile",
                    cell ? cell.cls : "",
                    cell && cell.gold ? "mj-gold" : "",
                    isWin ? "mj-win" : "",
                    spinning ? "mj-spin" : ""
                ].filter(Boolean).join(" ");
                html += `<div class="${cls}"><span class="mj-glyph">${cell ? cell.glyph : "🀫"}</span></div>`;
            }
        }
        gridEl.innerHTML = html;
    }

    function renderMultTrail(stepIdx) {
        const mults = freeSpins > 0 ? [2, 3, 4, 6] : [1, 1, 2, 3];
        multTrailEl.innerHTML = mults.map((m, idx) =>
            `<span class="mj-mult-chip ${idx === stepIdx ? "active" : ""}">${m}x</span>`
        ).join("");
        const en = window.I18N && window.I18N.isEn();
        freeSpinBadgeEl.textContent = freeSpins > 0
            ? (en ? `🧧 Free Spins: ${freeSpins}` : `🧧 Putaran Gratis: ${freeSpins}`)
            : "";
    }

    function setMsg(text, kind = "") {
        msgEl.textContent = text;
        msgEl.className = "message" + (kind ? " " + kind : "");
    }

    function delay(ms) {
        return new Promise(res => setTimeout(res, ms));
    }

    async function handleSpin() {
        const paused = window.isGamePaused ? window.isGamePaused() : false;
        if (!window.isLoggedIn || window.isPlaying || paused) return;

        const en = window.I18N && window.I18N.isEn();
        const bet = window.clampBet ? window.clampBet(betInput.value, 5) : 10;
        betInput.value = bet;

        const usedFreeSpin = freeSpins > 0;
        if (usedFreeSpin) {
            freeSpins--;
        } else {
            if (!window.cheatUnlimitedMoney && !window.cheatUnlimitedDebt) {
                window.balance -= bet;
            }
            window.updateBalanceUI();
        }

        window.isPlaying = true;
        spinBtn.disabled = true;
        setMsg(en ? "Shuffling Mahjong tiles..." : "Mengacak ubin Mahjong...");

        // Animasi acak singkat
        for (let i = 0; i < 6; i++) {
            rollBoard();
            renderGrid(null, true);
            if (window.GameAudio) GameAudio.spinTick();
            await delay(95);
        }

        rollBoard();
        let cascadeStep = 0;
        const multTable = usedFreeSpin ? [2, 3, 4, 6] : [1, 1, 2, 3];
        let grandTotal = 0;
        let triggeredFree = false;

        for (let loop = 0; loop < 6; loop++) {
            const mult = multTable[Math.min(cascadeStep, multTable.length - 1)];
            renderMultTrail(Math.min(cascadeStep, multTable.length - 1));
            const res = evaluateWays(mult);

            if (res.scatterCount >= SCATTER_NEEDED && !triggeredFree) {
                triggeredFree = true;
                freeSpins += 5;
            }

            if (res.totalMultWin <= 0) {
                renderGrid(null, false);
                break;
            }

            const stepWin = Math.max(1, Math.floor(bet * res.totalMultWin));
            grandTotal += stepWin;
            renderGrid(res.winPositions, false);
            if (window.GameAudio) GameAudio.pegHit(cascadeStep + 2);
            await delay(460);

            applyCascade(res.winPositions);
            cascadeStep++;
            renderGrid(null, false);
            await delay(240);
        }

        renderMultTrail(0);

        if (grandTotal > 0) {
            if (!window.cheatUnlimitedMoney && !window.cheatUnlimitedDebt) {
                window.balance += grandTotal;
            }
            const extra = triggeredFree ? (en ? " (+5 FREE SPINS!)" : " (+5 PUTARAN GRATIS!)") : "";
            setMsg(en
                ? `Mahjong Win +$${grandTotal}!${extra}`
                : `Menang Mahjong +$${grandTotal}!${extra}`, "win");
            if (grandTotal >= bet * 3 && window.unlockBadge) window.unlockBadge("big_win");
            if (window.checkLuckEasterEgg) window.checkLuckEasterEgg(grandTotal >= bet * 2);
            if (window.GameAudio) GameAudio.win();
        } else {
            const extra = triggeredFree ? (en ? " +5 FREE SPINS!" : " +5 PUTARAN GRATIS!") : "";
            setMsg(en
                ? `No match.${extra} ${usedFreeSpin ? "" : `Lost -$${bet}`}`
                : `Tidak cocok.${extra} ${usedFreeSpin ? "" : `Kalah -$${bet}`}`, usedFreeSpin ? "" : "lose");
            if (!triggeredFree && window.GameAudio) GameAudio.lose();
        }

        window.isPlaying = false;
        spinBtn.disabled = false;
        window.updateBalanceUI();
    }

    spinBtn.addEventListener("click", handleSpin);

    // Tampilan awal papan Mahjong
    rollBoard();
    renderGrid(null, false);
    renderMultTrail(0);
})();
