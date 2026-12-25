import { Language, RoundRecord, TeamId } from '../types/canasta';
import { getTableFeltTheme, TableFeltThemeId } from '../data/tableThemes';

export interface ScorecardImageInput {
  isGameOver: boolean;
  roundNumber: number;
  maxRounds: number;
  myTeamId: TeamId;
  youTeamName: string;
  oppTeamName: string;
  team1Score: number;
  team2Score: number;
  roundHistory: RoundRecord[];
  tournamentName?: string;
  feltThemeId?: TableFeltThemeId;
  lang: Language;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function truncateText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let cut = text;
  while (cut.length > 1 && ctx.measureText(`${cut}…`).width > maxWidth) {
    cut = cut.slice(0, -1);
  }
  return `${cut}…`;
}

export async function renderScorecardPngBlob(input: ScorecardImageInput): Promise<Blob> {
  const width = 1080;
  const height = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable');
  }

  const fr = input.lang === 'fr';
  const theme = getTableFeltTheme(input.feltThemeId ?? 'emerald');
  const myIsTeam2 = input.myTeamId === 'team2';

  // Aggregate Canasta counts across all played rounds
  let youPure = 0;
  let youImpure = 0;
  let oppPure = 0;
  let oppImpure = 0;
  for (const rec of input.roundHistory) {
    const rYou = myIsTeam2 ? rec.team2 : rec.team1;
    const rOpp = myIsTeam2 ? rec.team1 : rec.team2;
    youPure += rYou.pureCount;
    youImpure += rYou.impureCount;
    oppPure += rOpp.pureCount;
    oppImpure += rOpp.impureCount;
  }

  const youWon = input.team1Score > input.team2Score;
  const isTie = input.team1Score === input.team2Score;
  const winnerName = youWon ? input.youTeamName : input.oppTeamName;

  // 1. Rich table felt radial background
  const bgGrad = ctx.createRadialGradient(width * 0.5, height * 0.25, 80, width * 0.5, height * 0.5, 920);
  bgGrad.addColorStop(0, theme.canvasBgStart);
  bgGrad.addColorStop(0.6, theme.canvasBgMid);
  bgGrad.addColorStop(1, theme.canvasBgEnd);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  // Subtle gold outer frame
  drawRoundedRect(ctx, 36, 36, width - 72, height - 72, 36);
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.38)';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Inner subtle frame
  drawRoundedRect(ctx, 50, 50, width - 100, height - 100, 28);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.10)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // 2. Top Brand Header
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fcd34d';
  ctx.font = '700 26px "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText('JG INTERACTIVE GAMING', width / 2, 118);

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 54px Georgia, serif';
  ctx.fillText('CANASTA · HAND & FOOT', width / 2, 184);

  ctx.fillStyle = 'rgba(226, 232, 240, 0.82)';
  ctx.font = '600 25px "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif';
  const subtitle = input.tournamentName
    ? `${fr ? 'Règles de Rimouski' : 'Rimouski Rules'}  ·  🏆 ${input.tournamentName}`
    : `${fr ? 'Règles de Rimouski' : 'Rimouski Rules'}  ·  ${
        input.isGameOver
          ? fr
            ? `Match terminé (${input.roundNumber} manches)`
            : `Final Match (${input.roundNumber} Rounds)`
          : fr
            ? `Manche ${input.roundNumber} / ${input.maxRounds}`
            : `Round ${input.roundNumber} / ${input.maxRounds}`
      }`;
  ctx.fillText(truncateText(ctx, subtitle, width - 160), width / 2, 230);

  // 3. Winner / Status Banner
  drawRoundedRect(ctx, 84, 268, width - 168, 118, 24);
  ctx.fillStyle = input.isGameOver
    ? 'rgba(251, 191, 36, 0.16)'
    : 'rgba(15, 23, 42, 0.55)';
  ctx.fill();
  ctx.strokeStyle = input.isGameOver ? 'rgba(251, 191, 36, 0.65)' : 'rgba(255, 255, 255, 0.18)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#fde68a';
  ctx.font = '700 22px "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText(
    input.isGameOver
      ? isTie
        ? fr
          ? 'MATCH NUL'
          : 'TIED MATCH'
        : fr
          ? 'VAINQUEURS DE LA PARTIE'
          : 'MATCH CHAMPIONS'
      : fr
        ? 'POINTAGE EN COURS'
        : 'CURRENT MATCH SCORE',
    width / 2,
    312
  );

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 38px Georgia, serif';
  const headline = input.isGameOver
    ? isTie
      ? `${input.team1Score.toLocaleString()} — ${input.team2Score.toLocaleString()}`
      : `🏆 ${winnerName}`
    : `${input.team1Score.toLocaleString()}  vs  ${input.team2Score.toLocaleString()}`;
  ctx.fillText(truncateText(ctx, headline, width - 220), width / 2, 362);

  // 4. Two Team Score Cards
  const cardTop = 420;
  const cardWidth = 434;
  const cardHeight = 320;
  const gap = 44;
  const leftX = 84;
  const rightX = leftX + cardWidth + gap;

  const drawTeamCard = (
    x: number,
    name: string,
    score: number,
    pure: number,
    impure: number,
    accentColor: string,
    isWinner: boolean
  ) => {
    drawRoundedRect(ctx, x, cardTop, cardWidth, cardHeight, 26);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
    ctx.fill();
    ctx.strokeStyle = isWinner ? '#fbbf24' : accentColor;
    ctx.lineWidth = isWinner ? 3.5 : 2;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = accentColor;
    ctx.font = '800 26px "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText(truncateText(ctx, name, cardWidth - 48), x + cardWidth / 2, cardTop + 56);

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 72px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(score.toLocaleString(), x + cardWidth / 2, cardTop + 150);

    ctx.fillStyle = 'rgba(148, 163, 184, 0.9)';
    ctx.font = '600 20px "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText(fr ? 'POINTS CUMULATIFS' : 'TOTAL POINTS', x + cardWidth / 2, cardTop + 186);

    // Divider
    ctx.beginPath();
    ctx.moveTo(x + 34, cardTop + 214);
    ctx.lineTo(x + cardWidth - 34, cardTop + 214);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Pure & Impure Canasta counts
    ctx.fillStyle = '#fca5a5';
    ctx.font = '700 24px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(`♦ ${pure}`, x + cardWidth * 0.28, cardTop + 260);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '600 18px "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText(fr ? 'Pures (500)' : 'Pure (500)', x + cardWidth * 0.28, cardTop + 290);

    ctx.fillStyle = '#e2e8f0';
    ctx.font = '700 24px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(`♠ ${impure}`, x + cardWidth * 0.72, cardTop + 260);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '600 18px "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText(fr ? 'Impures (300)' : 'Impure (300)', x + cardWidth * 0.72, cardTop + 290);
  };

  drawTeamCard(
    leftX,
    input.youTeamName,
    input.team1Score,
    youPure,
    youImpure,
    '#fb923c',
    input.isGameOver && youWon
  );
  drawTeamCard(
    rightX,
    input.oppTeamName,
    input.team2Score,
    oppPure,
    oppImpure,
    '#c084fc',
    input.isGameOver && !youWon && !isTie
  );

  // 5. Round-by-Round Table
  const tableTop = 776;
  const visibleRounds = input.roundHistory.slice(-5);
  const rowHeight = 64;
  const tableHeight = 68 + visibleRounds.length * rowHeight + 16;

  drawRoundedRect(ctx, 84, tableTop, width - 168, Math.min(430, tableHeight), 24);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Table header
  ctx.textAlign = 'left';
  ctx.fillStyle = '#94a3b8';
  ctx.font = '700 22px "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText(fr ? 'MANCHE' : 'ROUND', 124, tableTop + 46);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#fdba74';
  ctx.fillText(truncateText(ctx, input.youTeamName, 260), 660, tableTop + 46);
  ctx.fillStyle = '#d8b4fe';
  ctx.fillText(truncateText(ctx, input.oppTeamName, 260), width - 124, tableTop + 46);

  visibleRounds.forEach((rec, idx) => {
    const ry = tableTop + 68 + idx * rowHeight;
    ctx.beginPath();
    ctx.moveTo(116, ry);
    ctx.lineTo(width - 116, ry);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 1;
    ctx.stroke();

    const rYou = myIsTeam2 ? rec.team2 : rec.team1;
    const rOpp = myIsTeam2 ? rec.team1 : rec.team2;

    ctx.textAlign = 'left';
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '700 24px "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif';
    const outLabel =
      rec.wentOutPlayerName && rec.wentOutPlayerName !== '—'
        ? ` · ${rec.wentOutPlayerName}`
        : '';
    ctx.fillText(
      truncateText(ctx, `${fr ? 'Manche' : 'Round'} ${rec.roundNumber}${outLabel}`, 310),
      124,
      ry + 42
    );

    ctx.textAlign = 'right';
    ctx.fillStyle = rYou.roundTotal >= 0 ? '#6ee7b7' : '#fda4af';
    ctx.font = '700 26px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(
      `${rYou.roundTotal >= 0 ? '+' : ''}${rYou.roundTotal.toLocaleString()}`,
      660,
      ry + 42
    );

    ctx.fillStyle = rOpp.roundTotal >= 0 ? '#6ee7b7' : '#fda4af';
    ctx.fillText(
      `${rOpp.roundTotal >= 0 ? '+' : ''}${rOpp.roundTotal.toLocaleString()}`,
      width - 124,
      ry + 42
    );
  });

  // 6. Footer
  const todayStr = new Date().toLocaleDateString(fr ? 'fr-CA' : 'en-CA', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(226, 232, 240, 0.72)';
  ctx.font = '600 22px "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText(
    `${todayStr}  ·  JG Interactive Gaming  ·  Built with Google AI Studio`,
    width / 2,
    height - 76
  );

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) {
        resolve(blob);
      } else {
        reject(new Error('Could not encode scorecard PNG'));
      }
    }, 'image/png');
  });
}

export async function shareOrDownloadScorecard(
  input: ScorecardImageInput
): Promise<'shared' | 'downloaded'> {
  const blob = await renderScorecardPngBlob(input);
  const dateStamp = new Date().toISOString().slice(0, 10);
  const filename = `canasta-scorecard-${dateStamp}.png`;
  const fr = input.lang === 'fr';
  const title = fr ? 'Pointage Canasta · Hand & Foot' : 'Canasta Hand & Foot Scorecard';
  const text = fr
    ? `${input.youTeamName} (${input.team1Score.toLocaleString()} pts) vs ${input.oppTeamName} (${input.team2Score.toLocaleString()} pts) — JG Interactive Gaming`
    : `${input.youTeamName} (${input.team1Score.toLocaleString()} pts) vs ${input.oppTeamName} (${input.team2Score.toLocaleString()} pts) — JG Interactive Gaming`;

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      const file = new File([blob], filename, { type: 'image/png' });
      const canShareFiles =
        typeof navigator.canShare === 'function' ? navigator.canShare({ files: [file] }) : false;
      if (canShareFiles) {
        await navigator.share({
          title,
          text,
          files: [file],
        });
        return 'shared';
      }
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        return 'shared';
      }
      // Fall through to download
    }
  }

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  return 'downloaded';
}
