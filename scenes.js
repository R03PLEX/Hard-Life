// =====================================================================
//  CinematicScenes — Panggung Visual & Partikel HTML5 Canvas untuk
//  Kelulusan Anak, Pemakaman End Run, Drowning in Debt, Bad Ending, & Good Ending
// =====================================================================
const CinematicScenes = (() => {
    let rafId = null;
    let activeCfg = null;
    let particles = [];
    let startTs = 0;
    let lightningAlpha = 0;
    let nextLightningAt = 0;

    function initParticles(theme, W, H) {
        particles = [];
        const count = (theme === "funeral" || theme === "bad_ending") ? 130
            : (theme === "debt_ending") ? 45
            : (theme === "reunion") ? 55
            : 40;

        for (let i = 0; i < count; i++) {
            if (theme === "funeral" || theme === "bad_ending") {
                particles.push({
                    x: Math.random() * W,
                    y: Math.random() * H,
                    vx: -1.4 - Math.random() * 0.8,
                    vy: 6.5 + Math.random() * 4.5,
                    len: 10 + Math.random() * 12,
                    alpha: 0.25 + Math.random() * 0.45
                });
            } else if (theme === "debt_ending") {
                // Uang & tagihan beterbangan / serpihan merah
                particles.push({
                    x: Math.random() * W,
                    y: Math.random() * H,
                    vx: (Math.random() - 0.5) * 1.4,
                    vy: 0.8 + Math.random() * 1.4,
                    rot: Math.random() * Math.PI * 2,
                    vrot: (Math.random() - 0.5) * 0.06,
                    size: 7 + Math.random() * 7,
                    kind: i % 3 === 0 ? "bill" : "spark",
                    alpha: 0.35 + Math.random() * 0.55
                });
            } else {
                // Cahaya hangat bokeh / kelopak emas
                particles.push({
                    x: Math.random() * W,
                    y: Math.random() * H,
                    vx: (Math.random() - 0.5) * 0.45,
                    vy: theme === "reunion" ? -(0.35 + Math.random() * 0.65) : (0.35 + Math.random() * 0.55),
                    r: 1.5 + Math.random() * 3.5,
                    phase: Math.random() * Math.PI * 2,
                    alpha: 0.25 + Math.random() * 0.6
                });
            }
        }
    }

    function drawPerson(ctx, x, y, scale, opts = {}) {
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(scale, scale);

        const bodyCol = opts.bodyColor || "#1a2540";
        const skinCol = opts.skinColor || "#f3c6a5";
        const kneel = !!opts.kneel;

        // Bayangan di lantai
        ctx.fillStyle = "rgba(0,0,0,0.38)";
        ctx.beginPath();
        ctx.ellipse(0, 2, 16, 4.5, 0, 0, Math.PI * 2);
        ctx.fill();

        if (kneel) {
            // Siluet berlutut
            ctx.fillStyle = bodyCol;
            ctx.beginPath();
            ctx.roundRect(-11, -34, 22, 26, 6);
            ctx.fill();
            ctx.beginPath();
            ctx.roundRect(-14, -12, 26, 12, 5);
            ctx.fill();
            ctx.fillStyle = skinCol;
            ctx.beginPath();
            ctx.arc(0, -43, 9.5, 0, Math.PI * 2);
            ctx.fill();
            // Rambut
            ctx.fillStyle = opts.hairColor || "#1c1c26";
            ctx.beginPath();
            ctx.arc(0, -45, 9.5, Math.PI, Math.PI * 2);
            ctx.fill();
        } else {
            // Kaki
            ctx.fillStyle = opts.pantsColor || "#12182b";
            ctx.fillRect(-8, -22, 6, 22);
            ctx.fillRect(2, -22, 6, 22);
            // Badan / Mantel
            ctx.fillStyle = bodyCol;
            ctx.beginPath();
            ctx.roundRect(-12, -52, 24, 32, 6);
            ctx.fill();
            // Kepala
            ctx.fillStyle = skinCol;
            ctx.beginPath();
            ctx.arc(0, -62, 10, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = opts.hairColor || "#1c1c26";
            ctx.beginPath();
            ctx.arc(0, -64, 10.2, Math.PI, Math.PI * 2);
            ctx.fill();

            if (opts.gradCap) {
                ctx.fillStyle = "#111629";
                ctx.fillRect(-13, -74, 26, 4);
                ctx.fillRect(-7, -77, 14, 4);
                ctx.strokeStyle = "#ffd54f";
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.moveTo(11, -72);
                ctx.lineTo(13, -63);
                ctx.stroke();
            }
            if (opts.bouquet) {
                ctx.fillStyle = "#ff5252";
                ctx.beginPath(); ctx.arc(13, -36, 4, 0, Math.PI * 2); ctx.fill();
                ctx.fillStyle = "#ffd54f";
                ctx.beginPath(); ctx.arc(17, -39, 3.5, 0, Math.PI * 2); ctx.fill();
                ctx.fillStyle = "#4caf50";
                ctx.fillRect(11, -34, 4, 8);
            }
            if (opts.umbrella) {
                ctx.strokeStyle = "#cfd8dc";
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.moveTo(8, -36);
                ctx.lineTo(8, -94);
                ctx.stroke();
                ctx.fillStyle = "#1c2438";
                ctx.beginPath();
                ctx.arc(8, -86, 28, Math.PI, Math.PI * 2);
                ctx.fill();
            }
        }
        ctx.restore();
    }

    function drawTombstone(ctx, x, y, hasFlower, t) {
        ctx.save();
        ctx.translate(x, y);
        ctx.fillStyle = "rgba(0,0,0,0.45)";
        ctx.beginPath(); ctx.ellipse(0, 2, 18, 4.5, 0, 0, Math.PI * 2); ctx.fill();

        const g = ctx.createLinearGradient(-14, -44, 14, 0);
        g.addColorStop(0, "#606c7a");
        g.addColorStop(1, "#37414d");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.roundRect(-14, -42, 28, 42, [14, 14, 2, 2]);
        ctx.fill();
        ctx.fillStyle = "#262d36";
        ctx.fillRect(-17, -5, 34, 6);

        // Salib / ukiran tipis
        ctx.strokeStyle = "rgba(220,230,240,0.35)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, -33); ctx.lineTo(0, -18);
        ctx.moveTo(-6, -28); ctx.lineTo(6, -28);
        ctx.stroke();

        // Lilin memorial berkelip
        const flick = 0.8 + Math.sin(t * 9 + x) * 0.2;
        ctx.fillStyle = "#eceff1";
        ctx.fillRect(16, -9, 5, 9);
        const lg = ctx.createRadialGradient(18.5, -12, 1, 18.5, -12, 14 * flick);
        lg.addColorStop(0, "rgba(255, 224, 130, 0.95)");
        lg.addColorStop(1, "rgba(255, 138, 0, 0)");
        ctx.fillStyle = lg;
        ctx.beginPath(); ctx.arc(18.5, -12, 14 * flick, 0, Math.PI * 2); ctx.fill();

        if (hasFlower) {
            ctx.fillStyle = "#ff5252";
            ctx.beginPath(); ctx.arc(-4, -2, 4, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = "#ffca28";
            ctx.beginPath(); ctx.arc(2, -3, 3.5, 0, Math.PI * 2); ctx.fill();
        }
        ctx.restore();
    }

    function renderFrame(ts) {
        if (!activeCfg) return;
        const canvas = document.getElementById("dramaCanvas");
        if (!canvas) return;
        const ctx = canvas.getContext("2d");
        const W = canvas.width;
        const H = canvas.height;
        const t = (ts - startTs) / 1000;
        const elapsed = activeCfg.getElapsed ? activeCfg.getElapsed() : t;
        const duration = activeCfg.durationSec || 20;
        const prog = Math.max(0, Math.min(1, elapsed / duration));
        const theme = activeCfg.theme;

        ctx.clearRect(0, 0, W, H);

        // Special First-Person Father POV Acts
        if (theme === "reunion") {
            renderReunionFirstPersonPOV(ctx, W, H, t, prog, activeCfg.kidsCount || 3, !!activeCfg.mamaAlive, particles);
            finishFrame(ctx, W, H);
            rafId = requestAnimationFrame(renderFrame);
            return;
        }
        if (theme === "bad_ending" && prog >= 0.48) {
            renderGraveyardFatherPOV(ctx, W, H, t, ts, 4, particles);
            finishFrame(ctx, W, H);
            rafId = requestAnimationFrame(renderFrame);
            return;
        }
        if (theme === "funeral" && prog >= 0.48) {
            renderGraveyardFatherPOV(ctx, W, H, t, ts, Math.max(1, Math.min(4, activeCfg.graveCount || 1)), particles);
            finishFrame(ctx, W, H);
            rafId = requestAnimationFrame(renderFrame);
            return;
        }
        if (theme === "debt_ending" && prog >= 0.50) {
            renderDebtFatherPOV(ctx, W, H, t, particles);
            finishFrame(ctx, W, H);
            rafId = requestAnimationFrame(renderFrame);
            return;
        }

        // 1. Langit & Latar Ruangan sesuai Tema
        const sky = ctx.createLinearGradient(0, 0, 0, H);
        if (theme === "graduation") {
            sky.addColorStop(0, "#1c3363");
            sky.addColorStop(0.55, "#4a6fa5");
            sky.addColorStop(1, "#e89f65");
        } else if (theme === "reunion") {
            sky.addColorStop(0, "#141d38");
            sky.addColorStop(0.55, "#2d284c");
            sky.addColorStop(1, "#5c342e");
        } else if (theme === "debt_ending") {
            sky.addColorStop(0, "#0b0712");
            sky.addColorStop(0.6, "#1f0c18");
            sky.addColorStop(1, "#0f0912");
        } else {
            sky.addColorStop(0, "#070b14");
            sky.addColorStop(0.6, "#131c2b");
            sky.addColorStop(1, "#182026");
        }
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, W, H);

        // Kilat petir untuk adegan duka
        if (theme === "funeral" || theme === "bad_ending") {
            if (ts > nextLightningAt) {
                lightningAlpha = 0.68;
                nextLightningAt = ts + 4200 + Math.random() * 4800;
                if (typeof GameAudio !== "undefined" && GameAudio.thunder) GameAudio.thunder();
            }
            if (lightningAlpha > 0.01) {
                ctx.fillStyle = `rgba(210, 230, 255, ${lightningAlpha})`;
                ctx.fillRect(0, 0, W, H);
                lightningAlpha *= 0.88;
            }
        }

        // 2. Elemen Latar Spesifik Adegan
        const floorY = H * 0.78;
        if (theme === "graduation" || theme === "reunion") {
            // Dinding ruang hangat & jendela bercahaya
            ctx.fillStyle = theme === "reunion" ? "rgba(255, 196, 110, 0.12)" : "rgba(255, 224, 150, 0.16)";
            ctx.fillRect(0, 0, W, floorY);

            // Jendela dengan cahaya bulan/matahari
            ctx.fillStyle = theme === "reunion" ? "#0d1a3a" : "#f7c27d";
            ctx.fillRect(46, 30, 82, 62);
            ctx.strokeStyle = "#3e2723";
            ctx.lineWidth = 4;
            ctx.strokeRect(46, 30, 82, 62);
            ctx.beginPath(); ctx.moveTo(87, 30); ctx.lineTo(87, 92); ctx.moveTo(46, 61); ctx.lineTo(128, 61); ctx.stroke();

            if (theme === "reunion") {
                // Bulan & bintang di jendela
                ctx.fillStyle = "#fff9c4";
                ctx.beginPath(); ctx.arc(106, 46, 8, 0, Math.PI * 2); ctx.fill();
            }

            // Sinar hangat dari jendela / pintu
            const beam = ctx.createLinearGradient(46, 30, 240, floorY);
            beam.addColorStop(0, theme === "reunion" ? "rgba(255, 210, 120, 0.14)" : "rgba(255, 230, 160, 0.25)");
            beam.addColorStop(1, "rgba(255, 210, 120, 0)");
            ctx.fillStyle = beam;
            ctx.beginPath();
            ctx.moveTo(46, 92); ctx.lineTo(128, 92); ctx.lineTo(260, floorY); ctx.lineTo(60, floorY);
            ctx.closePath();
            ctx.fill();

            // Pintu kanan
            const doorOpen = (theme === "reunion" && elapsed >= 28) || (theme === "graduation" && elapsed >= 14);
            ctx.fillStyle = doorOpen ? "#ffe0a3" : "#4e342e";
            ctx.fillRect(W - 86, floorY - 102, 52, 102);
            ctx.strokeStyle = "#2c1a16";
            ctx.lineWidth = 3;
            ctx.strokeRect(W - 86, floorY - 102, 52, 102);
            if (doorOpen) {
                const dg = ctx.createRadialGradient(W - 60, floorY - 50, 8, W - 60, floorY - 50, 140);
                dg.addColorStop(0, "rgba(255, 224, 150, 0.48)");
                dg.addColorStop(1, "rgba(255, 224, 150, 0)");
                ctx.fillStyle = dg;
                ctx.fillRect(W - 220, 0, 220, floorY);
            }

            // Lantai kayu hangat
            const fl = ctx.createLinearGradient(0, floorY, 0, H);
            fl.addColorStop(0, "#4a2e20");
            fl.addColorStop(1, "#26160e");
            ctx.fillStyle = fl;
            ctx.fillRect(0, floorY, W, H - floorY);
        } else if (theme === "debt_ending") {
            // Sirine merah-biru menyapu ruangan
            const sweep = Math.sin(t * 4);
            const rGlow = ctx.createRadialGradient(W * 0.2, 20, 10, W * 0.2, 40, 260);
            rGlow.addColorStop(0, `rgba(255, 23, 68, ${0.28 + sweep * 0.16})`);
            rGlow.addColorStop(1, "rgba(255, 23, 68, 0)");
            ctx.fillStyle = rGlow;
            ctx.fillRect(0, 0, W, H);

            const bGlow = ctx.createRadialGradient(W * 0.8, 20, 10, W * 0.8, 40, 260);
            bGlow.addColorStop(0, `rgba(41, 121, 255, ${0.28 - sweep * 0.16})`);
            bGlow.addColorStop(1, "rgba(41, 121, 255, 0)");
            ctx.fillStyle = bGlow;
            ctx.fillRect(0, 0, W, H);

            ctx.fillStyle = "#16111c";
            ctx.fillRect(0, floorY, W, H - floorY);
        } else {
            // Pemakaman berkabut + siluet pohon cemara
            ctx.fillStyle = "#0e151f";
            [40, 90, W - 70, W - 30].forEach((tx, idx) => {
                ctx.beginPath();
                ctx.moveTo(tx, floorY);
                ctx.lineTo(tx - 18, floorY);
                ctx.lineTo(tx - 2, floorY - (idx % 2 === 0 ? 110 : 88));
                ctx.lineTo(tx + 18, floorY);
                ctx.closePath();
                ctx.fill();
            });
            const gr = ctx.createLinearGradient(0, floorY, 0, H);
            gr.addColorStop(0, "#1d2824");
            gr.addColorStop(1, "#0e1312");
            ctx.fillStyle = gr;
            ctx.fillRect(0, floorY, W, H - floorY);
        }

        // 3. Aktor & Properti Adegan
        if (theme === "graduation") {
            const dadX = elapsed >= 15 ? 165 : 130;
            const childX = elapsed < 5 ? 290 : elapsed < 11 ? 210 : elapsed < 16 ? 195 : Math.min(W - 60, 195 + (elapsed - 15) * 58);
            drawPerson(ctx, dadX, floorY + 4, 1.15, { bodyColor: "#2c3e50", hairColor: "#1a1a1a" });
            drawPerson(ctx, childX, floorY + 4, 1.05, { bodyColor: "#1565c0", gradCap: true, hairColor: "#261a14" });
            if (elapsed >= 10 && elapsed <= 15) {
                // Aura pelukan hangat
                const hg = ctx.createRadialGradient(180, floorY - 40, 4, 180, floorY - 40, 56);
                hg.addColorStop(0, "rgba(255, 193, 7, 0.42)");
                hg.addColorStop(1, "rgba(255, 193, 7, 0)");
                ctx.fillStyle = hg;
                ctx.beginPath(); ctx.arc(180, floorY - 40, 56, 0, Math.PI * 2); ctx.fill();
            }
        } else if (theme === "funeral") {
            const graveCount = Math.max(1, Math.min(4, activeCfg.graveCount || 1));
            for (let i = 0; i < graveCount; i++) {
                drawTombstone(ctx, 295 + i * 58, floorY + 6, elapsed >= 12, t);
            }
            const dadX = elapsed < 6 ? Math.min(220, 75 + elapsed * 24) : 220;
            drawPerson(ctx, dadX, floorY + 6, 1.15, {
                bodyColor: "#111622",
                kneel: elapsed >= 6,
                bouquet: elapsed < 12,
                umbrella: elapsed < 6
            });
        } else if (theme === "bad_ending") {
            for (let i = 0; i < 4; i++) {
                drawTombstone(ctx, 260 + i * 58, floorY + 6, true, t);
            }
            const dadX = elapsed < 8 ? 85 + elapsed * 12 : 185;
            drawPerson(ctx, dadX, floorY + 6, 1.15, {
                bodyColor: "#0e131d",
                kneel: elapsed >= 8
            });
        } else if (theme === "debt_ending") {
            drawPerson(ctx, 135, floorY + 6, 1.12, { bodyColor: "#232a3d", kneel: true });
            const bossX = elapsed < 8 ? 405 : Math.max(255, 405 - (elapsed - 8) * 18);
            drawPerson(ctx, bossX, floorY + 6, 1.38, { bodyColor: "#3b1018", pantsColor: "#14080b" });
            drawPerson(ctx, bossX + 55, floorY + 6, 1.25, { bodyColor: "#2a1220", pantsColor: "#110810" });
        } else if (theme === "reunion") {
            // Act 1 (3rd Person): Ayah berdiri sedih menatap jendela malam, lalu ketukan pintu & berjalan ke pintu
            let dadX = 95;
            if (prog >= 0.25) {
                const walkP = Math.min(1, (prog - 0.25) / 0.11);
                dadX = 95 + walkP * (W - 185);
            }
            // Kepala sedikit tertunduk saat bersedih sebelum ketukan
            drawPerson(ctx, dadX, floorY + 4, 1.15, { bodyColor: "#2c3e50" });
            if (prog >= 0.20 && prog < 0.26) {
                // Efek gelombang ketukan di pintu
                const pulse = Math.abs(Math.sin(t * 14));
                ctx.strokeStyle = `rgba(255, 224, 130, ${0.85 * pulse})`;
                ctx.lineWidth = 2.5;
                ctx.beginPath();
                ctx.arc(W - 60, floorY - 52, 14 + pulse * 18, 0, Math.PI * 2);
                ctx.stroke();
            }
        }

        // 4. Partikel Atmosfer (Hujan / Bokeh / Kertas Utang)
        particles.forEach(p => {
            if (theme === "funeral" || theme === "bad_ending") {
                p.x += p.vx;
                p.y += p.vy;
                if (p.y > H) { p.y = -15; p.x = Math.random() * (W + 80); }
                if (p.x < 0) p.x += W;
                ctx.strokeStyle = `rgba(175, 205, 240, ${p.alpha})`;
                ctx.lineWidth = 1.2;
                ctx.beginPath();
                ctx.moveTo(p.x, p.y);
                ctx.lineTo(p.x + p.vx * 1.4, p.y + p.len);
                ctx.stroke();
            } else if (theme === "debt_ending") {
                p.x += p.vx;
                p.y += p.vy;
                p.rot += p.vrot;
                if (p.y > H + 15) { p.y = -15; p.x = Math.random() * W; }
                ctx.save();
                ctx.translate(p.x, p.y);
                ctx.rotate(p.rot);
                ctx.fillStyle = p.kind === "bill" ? `rgba(235, 225, 200, ${p.alpha * 0.75})` : `rgba(255, 64, 96, ${p.alpha})`;
                ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.6);
                ctx.restore();
            } else {
                p.x += p.vx;
                p.y += p.vy;
                if (p.y < -10) { p.y = H + 10; p.x = Math.random() * W; }
                if (p.y > H + 10) { p.y = -10; p.x = Math.random() * W; }
                const pulse = 0.65 + Math.sin(t * 2.5 + p.phase) * 0.35;
                ctx.fillStyle = theme === "reunion"
                    ? `rgba(255, 215, 110, ${p.alpha * pulse})`
                    : `rgba(255, 235, 175, ${p.alpha * pulse})`;
                ctx.beginPath();
                ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
                ctx.fill();
            }
        });

        // 5. Vignette & Cinematic Letterbox Bars
        finishFrame(ctx, W, H);

        rafId = requestAnimationFrame(renderFrame);
    }

    function finishFrame(ctx, W, H) {
        const vig = ctx.createRadialGradient(W / 2, H / 2, W * 0.25, W / 2, H / 2, W * 0.72);
        vig.addColorStop(0, "rgba(0,0,0,0)");
        vig.addColorStop(1, "rgba(0,0,0,0.48)");
        ctx.fillStyle = vig;
        ctx.fillRect(0, 0, W, H);

        ctx.fillStyle = "#04060c";
        ctx.fillRect(0, 0, W, 14);
        ctx.fillRect(0, H - 14, W, 14);
    }

    function drawBokeh(ctx, W, H, t, pts) {
        pts.forEach(p => {
            p.x += p.vx;
            p.y += p.vy;
            if (p.y < -10) { p.y = H + 10; p.x = Math.random() * W; }
            const pulse = 0.65 + Math.sin(t * 2.5 + p.phase) * 0.35;
            ctx.fillStyle = `rgba(255, 215, 110, ${p.alpha * pulse})`;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
            ctx.fill();
        });
    }

    function drawRain(ctx, W, H, pts) {
        pts.forEach(p => {
            p.x += p.vx;
            p.y += p.vy;
            if (p.y > H) { p.y = -15; p.x = Math.random() * (W + 80); }
            if (p.x < 0) p.x += W;
            ctx.strokeStyle = `rgba(175, 205, 240, ${p.alpha})`;
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(p.x + p.vx * 1.4, p.y + p.len);
            ctx.stroke();
        });
    }

    function renderGraveyardFatherPOV(ctx, W, H, t, ts, graveCount, pts) {
        const sky = ctx.createLinearGradient(0, 0, 0, H);
        sky.addColorStop(0, "#050912");
        sky.addColorStop(0.6, "#101826");
        sky.addColorStop(1, "#16201c");
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, W, H);

        if (ts > nextLightningAt) {
            lightningAlpha = 0.65;
            nextLightningAt = ts + 4000 + Math.random() * 4500;
            if (typeof GameAudio !== "undefined" && GameAudio.thunder) GameAudio.thunder();
        }
        if (lightningAlpha > 0.01) {
            ctx.fillStyle = `rgba(210, 230, 255, ${lightningAlpha})`;
            ctx.fillRect(0, 0, W, H);
            lightningAlpha *= 0.88;
        }

        // Wet ground close-up (Father kneeling POV)
        const gr = ctx.createLinearGradient(0, H * 0.62, 0, H);
        gr.addColorStop(0, "#1c2822");
        gr.addColorStop(1, "#0b110f");
        ctx.fillStyle = gr;
        ctx.fillRect(0, H * 0.62, W, H * 0.38);

        const spacing = Math.min(115, (W - 120) / Math.max(1, graveCount));
        const startX = W / 2 - ((graveCount - 1) * spacing) / 2;
        for (let i = 0; i < graveCount; i++) {
            drawTombstone(ctx, startX + i * spacing, H * 0.66, true, t + i);
        }

        // Father's kneeling hands holding white lilies in foreground POV
        const sway = Math.sin(t * 2) * 1.5;
        ctx.fillStyle = "#1a2030";
        ctx.beginPath(); ctx.roundRect(W / 2 - 125, H * 0.80, 62, 48, 12); ctx.fill();
        ctx.beginPath(); ctx.roundRect(W / 2 + 63, H * 0.80, 62, 48, 12); ctx.fill();
        ctx.fillStyle = "#e8b896";
        ctx.beginPath(); ctx.roundRect(W / 2 - 74, H * 0.77 + sway, 46, 24, 10); ctx.fill();
        ctx.beginPath(); ctx.roundRect(W / 2 + 28, H * 0.77 + sway, 46, 24, 10); ctx.fill();

        // Bouquet of white & red flowers between Father's hands
        ctx.fillStyle = "#2e7d32";
        ctx.beginPath(); ctx.roundRect(W / 2 - 22, H * 0.74 + sway, 44, 18, 6); ctx.fill();
        [-14, 0, 14].forEach((ox, idx) => {
            ctx.fillStyle = idx === 1 ? "#ff5252" : "#fffde7";
            ctx.beginPath(); ctx.arc(W / 2 + ox, H * 0.72 + sway, 8, 0, Math.PI * 2); ctx.fill();
        });

        drawRain(ctx, W, H, pts);
    }

    function renderDebtFatherPOV(ctx, W, H, t, pts) {
        const sky = ctx.createLinearGradient(0, 0, 0, H);
        sky.addColorStop(0, "#090510");
        sky.addColorStop(0.65, "#1a0b16");
        sky.addColorStop(1, "#120a14");
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, W, H);

        const sweep = Math.sin(t * 4.5);
        const rGlow = ctx.createRadialGradient(W * 0.18, 25, 10, W * 0.18, 40, 270);
        rGlow.addColorStop(0, `rgba(255, 23, 68, ${0.34 + sweep * 0.18})`);
        rGlow.addColorStop(1, "rgba(255, 23, 68, 0)");
        ctx.fillStyle = rGlow;
        ctx.fillRect(0, 0, W, H);

        const bGlow = ctx.createRadialGradient(W * 0.82, 25, 10, W * 0.82, 40, 270);
        bGlow.addColorStop(0, `rgba(41, 121, 255, ${0.34 - sweep * 0.18})`);
        bGlow.addColorStop(1, "rgba(41, 121, 255, 0)");
        ctx.fillStyle = bGlow;
        ctx.fillRect(0, 0, W, H);

        // Low-angle floor looking up at towering collectors (Father POV)
        ctx.fillStyle = "#18101c";
        ctx.fillRect(0, H * 0.72, W, H * 0.28);

        drawPerson(ctx, W * 0.36, H * 0.74, 1.55, { bodyColor: "#2c0d16", pantsColor: "#11070a" });
        drawPerson(ctx, W * 0.54, H * 0.75, 1.72, { bodyColor: "#3f101a", pantsColor: "#14080b" });
        drawPerson(ctx, W * 0.70, H * 0.74, 1.48, { bodyColor: "#24101d", pantsColor: "#110810" });

        // Dropped house key & Father's hands on floor in foreground POV
        ctx.fillStyle = "#ffd54f";
        ctx.beginPath(); ctx.arc(W * 0.48, H * 0.88, 6, 0, Math.PI * 2); ctx.fill();
        ctx.fillRect(W * 0.48 + 5, H * 0.87, 14, 3);
        ctx.fillStyle = "#e8b896";
        ctx.beginPath(); ctx.roundRect(W * 0.22, H * 0.83, 56, 26, 11); ctx.fill();
        ctx.beginPath(); ctx.roundRect(W * 0.66, H * 0.83, 56, 26, 11); ctx.fill();

        pts.forEach(p => {
            p.x += p.vx;
            p.y += p.vy;
            p.rot += p.vrot;
            if (p.y > H + 15) { p.y = -15; p.x = Math.random() * W; }
            ctx.save();
            ctx.translate(p.x, p.y);
            ctx.rotate(p.rot);
            ctx.fillStyle = p.kind === "bill" ? `rgba(235, 225, 200, ${p.alpha * 0.75})` : `rgba(255, 64, 96, ${p.alpha})`;
            ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.6);
            ctx.restore();
        });
    }

    function renderReunionFirstPersonPOV(ctx, W, H, t, prog, kidsCount, mamaAlive, pts) {
        const count = Math.max(1, Math.min(4, kidsCount || 3));
        const totalPeople = mamaAlive ? Math.min(4, count + 1) : count;
        const shirtColors = ["#1e88e5", "#8e24aa", "#00897b", "#f4511e"];
        const hairColors = ["#1c1c26", "#2b1d14", "#1b263b", "#3a2319"];

        function drawSmilingFace(cx, cy, r, shirt, wavePhase, opts = {}) {
            ctx.save();
            ctx.translate(cx, cy);
            ctx.fillStyle = shirt;
            ctx.beginPath();
            ctx.roundRect(-r * 1.4, r * 0.85, r * 2.8, r * 2.4, r * 0.6);
            ctx.fill();

            const waveY = Math.sin(t * 5 + wavePhase) * (r * 0.28);
            ctx.strokeStyle = "#f3c6a5";
            ctx.lineWidth = Math.max(4, r * 0.36);
            ctx.lineCap = "round";
            ctx.beginPath();
            if (opts.holdingDish) {
                ctx.moveTo(-r * 1.2, r * 1.5);
                ctx.lineTo(-r * 0.5, r * 1.9);
                ctx.moveTo(r * 1.2, r * 1.5);
                ctx.lineTo(r * 0.5, r * 1.9);
            } else if (opts.toastGlass) {
                ctx.moveTo(-r * 1.2, r * 1.55);
                ctx.lineTo(-r * 0.9, r * 2.05);
                ctx.moveTo(r * 1.25, r * 1.4);
                ctx.lineTo(r * 1.65, r * 0.45 + Math.sin(t * 4 + wavePhase) * (r * 0.14));
            } else {
                ctx.moveTo(r * 1.25, r * 1.35);
                ctx.lineTo(r * 1.85, r * 0.25 + waveY);
            }
            ctx.stroke();

            if (opts.holdingDish) {
                ctx.fillStyle = "#ffe082";
                ctx.beginPath();
                ctx.ellipse(0, r * 1.95, r * 0.88, r * 0.28, 0, 0, Math.PI * 2);
                ctx.fill();
                ctx.fillStyle = "#ff7043";
                ctx.beginPath();
                ctx.ellipse(0, r * 1.88, r * 0.55, r * 0.18, 0, 0, Math.PI * 2);
                ctx.fill();
            }
            if (opts.toastGlass) {
                const gx = r * 1.7;
                const gy = r * 0.22 + Math.sin(t * 4 + wavePhase) * (r * 0.14);
                ctx.fillStyle = "rgba(255, 248, 225, 0.85)";
                ctx.fillRect(gx - r * 0.18, gy - r * 0.35, r * 0.36, r * 0.48);
                ctx.fillStyle = "#ffb300";
                ctx.fillRect(gx - r * 0.15, gy - r * 0.15, r * 0.30, r * 0.25);
            }

            ctx.fillStyle = "#f3c6a5";
            ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = opts.hair || "#1c1c26";
            ctx.beginPath(); ctx.arc(0, -r * 0.22, r * 1.03, Math.PI, Math.PI * 2); ctx.fill();
            if (opts.isMama) {
                ctx.beginPath();
                ctx.arc(-r * 0.82, r * 0.15, r * 0.36, 0, Math.PI * 2);
                ctx.arc(r * 0.82, r * 0.15, r * 0.36, 0, Math.PI * 2);
                ctx.fill();
            }
            ctx.fillStyle = "#1a1a24";
            ctx.beginPath();
            ctx.arc(-r * 0.34, -r * 0.05, Math.max(1.5, r * 0.11), 0, Math.PI * 2);
            ctx.arc(r * 0.34, -r * 0.05, Math.max(1.5, r * 0.11), 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = "#7b2e26";
            ctx.lineWidth = Math.max(1.5, r * 0.11);
            ctx.beginPath();
            ctx.arc(0, r * 0.14, r * 0.4, 0.15 * Math.PI, 0.85 * Math.PI);
            ctx.stroke();
            ctx.restore();
        }

        if (prog < 0.16) {
            // CLIP 1: [Father POV] Quiet lonely night by the window looking at an old family photo
            const bg = ctx.createLinearGradient(0, 0, 0, H);
            bg.addColorStop(0, "#0b132b");
            bg.addColorStop(0.65, "#1c2541");
            bg.addColorStop(1, "#2a1b18");
            ctx.fillStyle = bg;
            ctx.fillRect(0, 0, W, H);

            // Night window
            ctx.fillStyle = "#081229";
            ctx.fillRect(W * 0.28, 22, W * 0.44, 108);
            ctx.strokeStyle = "#4e342e";
            ctx.lineWidth = 6;
            ctx.strokeRect(W * 0.28, 22, W * 0.44, 108);
            ctx.beginPath();
            ctx.moveTo(W * 0.5, 22); ctx.lineTo(W * 0.5, 130);
            ctx.moveTo(W * 0.28, 76); ctx.lineTo(W * 0.72, 76);
            ctx.stroke();
            ctx.fillStyle = "#fff9c4";
            ctx.beginPath(); ctx.arc(W * 0.63, 46, 11, 0, Math.PI * 2); ctx.fill();

            // Windowsill / Table
            ctx.fillStyle = "#4a2c20";
            ctx.fillRect(0, H * 0.66, W, H * 0.34);

            // Framed family photo held in Father's hands (POV)
            const tilt = Math.sin(t * 1.6) * 0.02;
            ctx.save();
            ctx.translate(W * 0.46, H * 0.74);
            ctx.rotate(tilt);
            ctx.fillStyle = "#8d6e63";
            ctx.beginPath(); ctx.roundRect(-48, -36, 96, 68, 6); ctx.fill();
            ctx.fillStyle = "#ffe8c2";
            ctx.fillRect(-40, -28, 80, 52);
            // Tiny silhouettes inside photo
            [-22, -7, 8, 22].forEach((px, idx) => {
                ctx.fillStyle = shirtColors[idx % shirtColors.length];
                ctx.beginPath(); ctx.arc(px, -4, 6, 0, Math.PI * 2); ctx.fill();
                ctx.fillRect(px - 5, 2, 10, 14);
            });
            ctx.restore();
            // Dad's hands holding photo
            ctx.fillStyle = "#e8b896";
            ctx.beginPath(); ctx.roundRect(W * 0.46 - 72, H * 0.78, 34, 24, 9); ctx.fill();
            ctx.beginPath(); ctx.roundRect(W * 0.46 + 38, H * 0.78, 34, 24, 9); ctx.fill();
            // Warm mug on right
            ctx.fillStyle = "#eceff1";
            ctx.fillRect(W * 0.76, H * 0.73, 24, 26);
        } else if (prog < 0.28) {
            // CLIP 2: [Father POV] Knock at the door & walking across room to grab the handle
            const walkP = (prog - 0.16) / 0.12;
            const bob = Math.sin(t * 9) * (walkP > 0.2 ? 4 : 0);
            const zoom = 1 + walkP * 0.42;

            const bg = ctx.createLinearGradient(0, 0, 0, H);
            bg.addColorStop(0, "#181d38");
            bg.addColorStop(1, "#33221c");
            ctx.fillStyle = bg;
            ctx.fillRect(0, 0, W, H);

            ctx.save();
            ctx.translate(W / 2, H / 2 + bob);
            ctx.scale(zoom, zoom);
            ctx.translate(-W / 2, -H / 2);

            // Front door straight ahead
            ctx.fillStyle = "#4e342e";
            ctx.fillRect(W / 2 - 64, 24, 128, 175);
            ctx.strokeStyle = "#2b1814";
            ctx.lineWidth = 4;
            ctx.strokeRect(W / 2 - 64, 24, 128, 175);
            ctx.strokeRect(W / 2 - 48, 40, 96, 62);
            ctx.strokeRect(W / 2 - 48, 114, 96, 68);
            // Brass handle
            ctx.fillStyle = "#ffd54f";
            ctx.beginPath(); ctx.arc(W / 2 + 44, 116, 6, 0, Math.PI * 2); ctx.fill();

            // Knocking shockwave rings
            if (walkP < 0.55) {
                const pulse = Math.abs(Math.sin(t * 14));
                ctx.strokeStyle = `rgba(255, 224, 130, ${0.85 * pulse})`;
                ctx.lineWidth = 2.5;
                ctx.beginPath();
                ctx.arc(W / 2, 85, 16 + pulse * 26, 0, Math.PI * 2);
                ctx.stroke();
            }
            ctx.restore();

            // Father's hand reaching toward doorknob in foreground POV
            const reach = Math.max(0, (walkP - 0.35) / 0.65);
            ctx.fillStyle = "#e8b896";
            ctx.beginPath();
            ctx.roundRect(W * 0.56 + (1 - reach) * 55, H * (0.86 - reach * 0.28), 44, 24, 10);
            ctx.fill();
        } else if (prog < 0.44) {
            // CLIP 3: [Father POV] Opening the door — Children & family rush in smiling!
            const openAmt = Math.min(1, (prog - 0.28) / 0.08);
            const rushP = Math.max(0, Math.min(1, (prog - 0.31) / 0.13));

            const bg = ctx.createLinearGradient(0, 0, 0, H);
            bg.addColorStop(0, "#101b3a");
            bg.addColorStop(1, "#3b241d");
            ctx.fillStyle = bg;
            ctx.fillRect(0, 0, W, H);

            const glow = ctx.createRadialGradient(W / 2, H * 0.45, 10, W / 2, H * 0.45, W * 0.58);
            glow.addColorStop(0, `rgba(255, 224, 150, ${0.60 * openAmt})`);
            glow.addColorStop(1, "rgba(255, 180, 90, 0)");
            ctx.fillStyle = glow;
            ctx.fillRect(0, 0, W, H);

            if (openAmt > 0.35) {
                for (let i = 0; i < totalPeople; i++) {
                    const spread = (i - (totalPeople - 1) / 2);
                    const scaleR = 13 + rushP * 20;
                    const cx = W / 2 + spread * (44 + rushP * 68);
                    const bounce = Math.abs(Math.sin(t * 7 + i * 1.4)) * 6;
                    const cy = H * (0.47 + rushP * 0.09) - bounce;
                    drawSmilingFace(cx, cy, scaleR, shirtColors[i % shirtColors.length], i * 1.3, {
                        holdingDish: i % 2 === 1,
                        isMama: mamaAlive && i === 0,
                        hair: hairColors[i % hairColors.length]
                    });
                }
            }

            const doorW = (W * 0.48) * (1 - openAmt * 0.9);
            ctx.fillStyle = "#3e2723";
            ctx.fillRect(0, 0, doorW, H);
            ctx.fillRect(W - doorW, 0, doorW, H);
            if (openAmt < 0.75) {
                ctx.fillStyle = "#f3c6a5";
                ctx.beginPath();
                ctx.roundRect(W - doorW - 34, H * 0.62, 46, 22, 10);
                ctx.fill();
            }
        } else if (prog < 0.62) {
            // CLIP 4: [Father POV] Setting the dining table together — bringing steaming dishes & lighting candles!
            const prepP = (prog - 0.44) / 0.18;
            const warm = ctx.createLinearGradient(0, 0, 0, H);
            warm.addColorStop(0, "#24172b");
            warm.addColorStop(0.55, "#42231e");
            warm.addColorStop(1, "#2a1610");
            ctx.fillStyle = warm;
            ctx.fillRect(0, 0, W, H);

            const ch = ctx.createRadialGradient(W / 2, 24, 10, W / 2, 70, W * 0.65);
            ch.addColorStop(0, "rgba(255, 224, 140, 0.5)");
            ch.addColorStop(1, "rgba(255, 180, 90, 0)");
            ctx.fillStyle = ch;
            ctx.fillRect(0, 0, W, H);

            // Family members bustling happily behind the table placing dishes
            for (let i = 0; i < totalPeople; i++) {
                const spread = (i - (totalPeople - 1) / 2);
                const walkOffset = Math.sin(t * 2.8 + i * 1.7) * 14;
                const cx = W / 2 + spread * 112 + walkOffset;
                const cy = H * 0.39 + Math.abs(Math.sin(t * 4 + i)) * 3;
                drawSmilingFace(cx, cy, 20, shirtColors[i % shirtColors.length], i, {
                    holdingDish: true,
                    isMama: mamaAlive && i === 0,
                    hair: hairColors[i % hairColors.length]
                });
            }

            // Dining table
            const tbl = ctx.createLinearGradient(0, H * 0.58, 0, H);
            tbl.addColorStop(0, "#795548");
            tbl.addColorStop(1, "#3e2723");
            ctx.fillStyle = tbl;
            ctx.beginPath();
            ctx.moveTo(35, H * 0.58); ctx.lineTo(W - 35, H * 0.58);
            ctx.lineTo(W + 30, H); ctx.lineTo(-30, H);
            ctx.closePath();
            ctx.fill();

            // Dishes appearing progressively as prepP rises
            if (prepP > 0.15) {
                ctx.fillStyle = "#fff8e1";
                ctx.beginPath(); ctx.ellipse(W / 2 - 80, H * 0.72, 32, 11, 0, 0, Math.PI * 2); ctx.fill();
                ctx.fillStyle = "#ef5350";
                ctx.beginPath(); ctx.arc(W / 2 - 80, H * 0.71, 8, 0, Math.PI * 2); ctx.fill();
            }
            if (prepP > 0.45) {
                ctx.fillStyle = "#fff8e1";
                ctx.beginPath(); ctx.ellipse(W / 2, H * 0.72, 52, 17, 0, 0, Math.PI * 2); ctx.fill();
                ctx.fillStyle = "#d97736";
                ctx.beginPath(); ctx.ellipse(W / 2, H * 0.70, 34, 12, 0, 0, Math.PI * 2); ctx.fill();
            }
            if (prepP > 0.72) {
                ctx.fillStyle = "#fff8e1";
                ctx.beginPath(); ctx.ellipse(W / 2 + 86, H * 0.72, 30, 11, 0, 0, Math.PI * 2); ctx.fill();
                ctx.fillStyle = "#66bb6a";
                ctx.beginPath(); ctx.ellipse(W / 2 + 86, H * 0.71, 20, 7, 0, 0, Math.PI * 2); ctx.fill();
            }

            // Father's hands setting a warm platter onto the table (POV)
            ctx.fillStyle = "#f3c6a5";
            ctx.beginPath(); ctx.roundRect(W / 2 - 88, H * 0.85, 36, 20, 9); ctx.fill();
            ctx.beginPath(); ctx.roundRect(W / 2 + 52, H * 0.85, 36, 20, 9); ctx.fill();
        } else if (prog < 0.85) {
            // CLIP 5: [Father POV] The Grand Family Feast & Cheerful Toast!
            const warm = ctx.createLinearGradient(0, 0, 0, H);
            warm.addColorStop(0, "#24172b");
            warm.addColorStop(0.55, "#47231b");
            warm.addColorStop(1, "#2a1610");
            ctx.fillStyle = warm;
            ctx.fillRect(0, 0, W, H);

            // Warm chandelier glow
            const ch = ctx.createRadialGradient(W / 2, 20, 8, W / 2, 70, W * 0.68);
            ch.addColorStop(0, "rgba(255, 224, 140, 0.65)");
            ch.addColorStop(1, "rgba(255, 180, 90, 0)");
            ctx.fillStyle = ch;
            ctx.fillRect(0, 0, W, H);

            // Whole family seated across the feast table raising glasses in toast!
            for (let i = 0; i < totalPeople; i++) {
                const spread = (i - (totalPeople - 1) / 2);
                const cx = W / 2 + spread * 114;
                const cy = H * 0.39 + Math.sin(t * 2.8 + i) * 2;
                drawSmilingFace(cx, cy, 22, shirtColors[i % shirtColors.length], i, {
                    toastGlass: true,
                    isMama: mamaAlive && i === 0,
                    hair: hairColors[i % hairColors.length]
                });
            }

            // Rich dining table surface (Father's POV at the head of the table)
            const tbl = ctx.createLinearGradient(0, H * 0.56, 0, H);
            tbl.addColorStop(0, "#7b4f3a");
            tbl.addColorStop(1, "#3b221a");
            ctx.fillStyle = tbl;
            ctx.beginPath();
            ctx.moveTo(30, H * 0.56); ctx.lineTo(W - 30, H * 0.56);
            ctx.lineTo(W + 30, H); ctx.lineTo(-30, H);
            ctx.closePath();
            ctx.fill();

            // Festive red-and-gold table runner
            ctx.fillStyle = "#8e1b24";
            ctx.beginPath();
            ctx.moveTo(W / 2 - 42, H * 0.56); ctx.lineTo(W / 2 + 42, H * 0.56);
            ctx.lineTo(W / 2 + 78, H); ctx.lineTo(W / 2 - 78, H);
            ctx.closePath();
            ctx.fill();

            // Side Dishes: Soup pot (left), Salad & Fruit bowl (right), Bread basket
            ctx.fillStyle = "#cfd8dc";
            ctx.beginPath(); ctx.ellipse(W * 0.27, H * 0.72, 32, 13, 0, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = "#ffca28";
            ctx.beginPath(); ctx.ellipse(W * 0.27, H * 0.71, 24, 8, 0, 0, Math.PI * 2); ctx.fill();

            ctx.fillStyle = "#fff8e1";
            ctx.beginPath(); ctx.ellipse(W * 0.73, H * 0.72, 32, 13, 0, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = "#66bb6a";
            ctx.beginPath(); ctx.ellipse(W * 0.73, H * 0.71, 22, 8, 0, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = "#ef5350";
            ctx.beginPath(); ctx.arc(W * 0.71, H * 0.70, 5, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = "#ffa726";
            ctx.beginPath(); ctx.arc(W * 0.75, H * 0.70, 5, 0, Math.PI * 2); ctx.fill();

            // Centerpiece Grand Roast Feast Platter + animated rising steam
            ctx.fillStyle = "#fff8e1";
            ctx.beginPath(); ctx.ellipse(W / 2, H * 0.71, 58, 19, 0, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = "#c96a2b";
            ctx.beginPath(); ctx.ellipse(W / 2, H * 0.69, 38, 14, 0, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = "#ffd54f";
            ctx.beginPath(); ctx.arc(W / 2 - 26, H * 0.72, 4, 0, Math.PI * 2); ctx.fill();
            ctx.beginPath(); ctx.arc(W / 2 + 26, H * 0.72, 4, 0, Math.PI * 2); ctx.fill();

            // Rising animated steam wisps
            ctx.strokeStyle = "rgba(255, 250, 235, 0.36)";
            ctx.lineWidth = 2;
            for (let s = 0; s < 3; s++) {
                const sx = W / 2 - 18 + s * 18 + Math.sin(t * 3 + s) * 4;
                const sy = H * 0.63 - ((t * 14 + s * 8) % 18);
                ctx.beginPath();
                ctx.moveTo(sx, sy + 10);
                ctx.quadraticCurveTo(sx + 5, sy + 5, sx - 2, sy);
                ctx.stroke();
            }

            // Twin glowing candles
            [W / 2 - 74, W / 2 + 74].forEach((cx, idx) => {
                ctx.fillStyle = "#fffde7";
                ctx.fillRect(cx - 3, H * 0.56, 6, 20);
                const flk = 0.85 + Math.sin(t * 11 + idx) * 0.15;
                ctx.fillStyle = `rgba(255, 213, 79, ${0.9 * flk})`;
                ctx.beginPath(); ctx.arc(cx, H * 0.54, 6 * flk, 0, Math.PI * 2); ctx.fill();
            });

            // Father's POV foreground: Plate with food, fork hand, & raised toast glass!
            ctx.fillStyle = "#eceff1";
            ctx.beginPath(); ctx.ellipse(W / 2, H * 0.90, 50, 15, 0, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = "#e07a3d";
            ctx.beginPath(); ctx.ellipse(W / 2 - 8, H * 0.89, 18, 8, 0, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = "#81c784";
            ctx.beginPath(); ctx.ellipse(W / 2 + 16, H * 0.90, 12, 6, 0, 0, Math.PI * 2); ctx.fill();

            // Dad's left hand on table
            ctx.fillStyle = "#f3c6a5";
            ctx.beginPath(); ctx.roundRect(W / 2 - 115, H * 0.85, 42, 24, 10); ctx.fill();
            // Dad's right hand raising toast glass
            const toastBob = Math.sin(t * 4) * 4;
            ctx.beginPath(); ctx.roundRect(W / 2 + 66, H * 0.81 + toastBob, 42, 24, 10); ctx.fill();
            ctx.fillStyle = "rgba(255, 250, 230, 0.88)";
            ctx.fillRect(W / 2 + 74, H * 0.72 + toastBob, 18, 24);
            ctx.fillStyle = "#ffb300";
            ctx.fillRect(W / 2 + 76, H * 0.79 + toastBob, 14, 14);
        } else {
            // CLIP 6: [Father POV] Cozy Fireside Keepsake Polaroid Finale
            const finP = (prog - 0.85) / 0.15;
            const bg = ctx.createLinearGradient(0, 0, 0, H);
            bg.addColorStop(0, "#1c1324");
            bg.addColorStop(0.6, "#3b1f18");
            bg.addColorStop(1, "#24130d");
            ctx.fillStyle = bg;
            ctx.fillRect(0, 0, W, H);

            // Warm hearth / lamp glow
            const hg = ctx.createRadialGradient(W / 2, H * 0.5, 16, W / 2, H * 0.5, W * 0.65);
            hg.addColorStop(0, "rgba(255, 200, 110, 0.52)");
            hg.addColorStop(1, "rgba(255, 140, 60, 0)");
            ctx.fillStyle = hg;
            ctx.fillRect(0, 0, W, H);

            // Polaroid frame in center showing smiling family
            ctx.save();
            ctx.translate(W / 2, H * 0.48);
            ctx.fillStyle = "#fafafa";
            ctx.beginPath(); ctx.roundRect(-145, -80, 290, 164, 8); ctx.fill();
            ctx.fillStyle = "#2d1d24";
            ctx.fillRect(-133, -68, 266, 114);
            for (let i = 0; i < totalPeople; i++) {
                const spread = (i - (totalPeople - 1) / 2);
                const cx = spread * 54;
                drawSmilingFace(cx, -14, 17, shirtColors[i % shirtColors.length], i, {
                    isMama: mamaAlive && i === 0,
                    hair: hairColors[i % hairColors.length]
                });
            }
            ctx.fillStyle = "#3e2723";
            ctx.font = "bold 13px 'Segoe UI', Arial, sans-serif";
            ctx.textAlign = "center";
            ctx.fillText("🏡 HOME SWEET HOME", 0, 68);
            ctx.restore();

            // Father's hands holding the fresh Polaroid in POV
            ctx.fillStyle = "#f3c6a5";
            ctx.beginPath(); ctx.roundRect(W / 2 - 165, H * 0.68, 42, 24, 10); ctx.fill();
            ctx.beginPath(); ctx.roundRect(W / 2 + 123, H * 0.68, 42, 24, 10); ctx.fill();

            // Brief camera flash at start of Clip 6
            if (finP < 0.25) {
                const flashA = (1 - finP / 0.25) * 0.65;
                ctx.fillStyle = `rgba(255, 255, 245, ${flashA})`;
                ctx.fillRect(0, 0, W, H);
            }
        }

        drawBokeh(ctx, W, H, t, pts);
    }

    function start(cfg) {
        stop();
        activeCfg = cfg;
        startTs = performance.now();
        nextLightningAt = startTs + 1800;
        const canvas = document.getElementById("dramaCanvas");
        if (canvas) {
            initParticles(cfg.theme || "graduation", canvas.width, canvas.height);
        }
        rafId = requestAnimationFrame(renderFrame);
    }

    function stop() {
        if (rafId) {
            cancelAnimationFrame(rafId);
            rafId = null;
        }
        activeCfg = null;
    }

    return { start, stop };
})();
window.CinematicScenes = CinematicScenes;
