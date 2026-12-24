const $ = (id) => document.getElementById(id);

document.querySelectorAll("[data-text]").forEach((el) => {
  el.textContent = TEXT[el.dataset.text];
});

// ---------- The model ----------
// A simplified teaching model, not a real airflow simulation.
// Air leaves each side of the ball at some angle, measured from the front.
// The ball is pushed towards the side where the air leaves later.
// The ranges follow Grimshaw et al. (2024); the straight lines between them are ours.
function getSwing(ball) {
  const seamRough = ball.seamSide / 100; // 0 = shiny, 1 = very rough
  const otherRough = ball.otherSide / 100;

  // Roughness on the other side lowers the speed where swing flips.
  const flipSpeed = 150 - 60 * otherRough;

  // A shiny ball flips suddenly, a rough one more gradually.
  const width = 1 + 3 * otherRough;
  const flipped = 1 / (1 + Math.exp(-(ball.speed - flipSpeed) / width)); // 0 to 1

  const slowAngle = 80 + 15 * otherRough; // other side, before the flip
  const fastAngle = 130 - 8 * otherRough; // other side, after the flip
  const otherAngle = slowAngle + (fastAngle - slowAngle) * flipped;
  const seamAngle = 120 - 16 * seamRough;

  // A 40 degree gap is about 52 cm of swing. Negative means reverse.
  const cm = ((seamAngle - otherAngle) / 40) * 52;
  return { cm, seamAngle, otherAngle };
}

// Where the ball ends up on screen: positive = up.
const sideways = (ball) => getSwing(ball).cm * (ball.seamUp ? 1 : -1);

// ---------- Drawing the pitch ----------
const START_X = 40;
const END_X = 750;
const PIXELS_PER_CM = 2.3; // sideways movement is exaggerated

const colourOf = (cm) => (cm >= 0 ? "#1f4fa3" : "#b3202a");

function pointOnPath(offset, t) {
  return { x: START_X + (END_X - START_X) * t, y: 150 - offset * PIXELS_PER_CM * t * t };
}

function clearPitch(ctx) {
  ctx.clearRect(0, 0, 800, 300);
  ctx.setLineDash([8, 8]);
  ctx.strokeStyle = "gray";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(START_X, 150);
  ctx.lineTo(END_X, 150);
  ctx.stroke();
  ctx.setLineDash([]);
}

// Draws the path up to t, where 0 = just released and 1 = at the batter.
function drawPath(ctx, ball, t = 1) {
  const offset = sideways(ball);
  ctx.strokeStyle = colourOf(getSwing(ball).cm);
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(START_X, 150);
  for (let i = 1; i <= 40; i++) {
    const p = pointOnPath(offset, (t * i) / 40);
    ctx.lineTo(p.x, p.y);
  }
  ctx.stroke();
  const end = pointOnPath(offset, t);
  ctx.fillStyle = "#7a1016";
  ctx.beginPath();
  ctx.arc(end.x, end.y, 10, 0, Math.PI * 2);
  ctx.fill();
}

// Calls draw(t) with t going from 0 to 1, then calls done.
function animate(draw, done) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
    draw(1);
    done();
    return;
  }
  const began = performance.now();
  function frame(now) {
    const t = Math.min(1, Math.max(0, (now - began) / 900));
    draw(t);
    if (t < 1) requestAnimationFrame(frame);
    else done();
  }
  requestAnimationFrame(frame);
}

// ---------- Drawing the airflow ----------
function drawAir(ball) {
  const ctx = $("air").getContext("2d");
  const { cm, seamAngle, otherAngle } = getSwing(ball);
  const R = 62;
  const rad = Math.PI / 180;
  // The ball flies right, so its front is on the right and the air trails left.
  const edge = (angle, side) => ({ x: Math.cos(angle * rad) * R, y: side * Math.sin(angle * rad) * R });

  ctx.clearRect(0, 0, 400, 300);
  ctx.save();
  ctx.translate(250, 150);
  if (!ball.seamUp) ctx.scale(1, -1); // mirror everything
  // From here on, the seam side is always the top (y is negative).
  const top = edge(seamAngle, -1);
  const bottom = edge(otherAngle, 1);
  const push = cm * 1.1; // the wake bends the opposite way to the ball

  // Wake
  ctx.fillStyle = "rgba(255, 255, 255, 0.75)";
  ctx.beginPath();
  ctx.moveTo(top.x, top.y);
  ctx.quadraticCurveTo(-120, top.y, -250, top.y + push);
  ctx.lineTo(-250, bottom.y + push);
  ctx.quadraticCurveTo(-120, bottom.y, bottom.x, bottom.y);
  ctx.fill();

  // Air streams
  ctx.strokeStyle = "#5b7a8c";
  ctx.lineWidth = 2;
  for (const gap of [10, 28, 46]) {
    for (const [side, leave] of [[-1, top], [1, bottom]]) {
      ctx.beginPath();
      ctx.moveTo(150, side * gap * 0.7);
      ctx.bezierCurveTo(70, side * gap, 60, side * (R + gap), 0, side * (R + gap));
      ctx.quadraticCurveTo(-120, leave.y + side * gap, -250, leave.y + side * gap + push);
      ctx.stroke();
    }
  }

  // Ball: each half gets duller as it gets rougher
  const shade = (rough) => `hsl(357, ${75 - rough * 0.5}%, ${32 + rough * 0.2}%)`;
  ctx.fillStyle = shade(ball.seamSide);
  ctx.beginPath();
  ctx.arc(0, 0, R, Math.PI, 0);
  ctx.fill();
  ctx.fillStyle = shade(ball.otherSide);
  ctx.beginPath();
  ctx.arc(0, 0, R, 0, Math.PI);
  ctx.fill();

  // Seam, tilted 20 degrees
  const tip = edge(20, -1);
  ctx.strokeStyle = "white";
  ctx.lineWidth = 5;
  ctx.setLineDash([5, 3]);
  ctx.beginPath();
  ctx.moveTo(-tip.x, -tip.y);
  ctx.lineTo(tip.x, tip.y);
  ctx.stroke();
  ctx.setLineDash([]);

  // Dots where the air leaves the ball
  ctx.fillStyle = "#ffcf33";
  for (const p of [top, bottom]) {
    ctx.beginPath();
    ctx.arc(p.x, p.y, 6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// ---------- Sliders ----------
const NEW_BALL = { speed: 130, seamSide: 0, otherSide: 0, seamUp: true };
const OLD_BALL = { speed: 130, seamSide: 80, otherSide: 60, seamUp: true };
const SLIDERS = ["speed", "seamSide", "otherSide"];
let seamUp = true;

function readBall() {
  return {
    speed: Number($("speed").value),
    seamSide: Number($("seamSide").value),
    otherSide: Number($("otherSide").value),
    seamUp,
  };
}

function setBall(ball) {
  SLIDERS.forEach((id) => ($(id).value = ball[id]));
  seamUp = ball.seamUp;
  update();
}

function describe(cm) {
  if (Math.abs(cm) < 5) return TEXT.straight;
  return `${cm > 0 ? TEXT.normal : TEXT.reverse}: ${Math.abs(Math.round(cm))} cm`;
}

function update() {
  const ball = readBall();
  const ctx = $("pitch").getContext("2d");
  $("speedLabel").textContent = ball.speed + " km/h";
  $("seamSideLabel").textContent = ball.seamSide;
  $("otherSideLabel").textContent = ball.otherSide;
  $("seam").textContent = seamUp ? TEXT.seamUp : TEXT.seamDown;
  clearPitch(ctx);
  if (round === null) {
    drawAir(ball);
    drawPath(ctx, ball);
    $("swingLabel").textContent = describe(getSwing(ball).cm);
  } else {
    drawTarget(ctx); // no preview during the challenge
    $("swingLabel").textContent = "";
  }
}

// ---------- Guess ----------
function guess(message) {
  $("guessSame").disabled = $("guessOpposite").disabled = true;
  const ctx = $("guessPitch").getContext("2d");
  animate(
    (t) => {
      clearPitch(ctx);
      drawPath(ctx, NEW_BALL, t);
      drawPath(ctx, OLD_BALL, t);
    },
    () => ($("guessResult").textContent = message)
  );
}

// ---------- Challenge ----------
// target is in cm, positive = up. locked controls can't be changed.
const ROUNDS = [
  { target: -50, start: NEW_BALL, locked: [], maxSpeed: 160 },
  { target: -30, start: NEW_BALL, locked: ["seam", "otherSide"], maxSpeed: 160 },
  { target: -24, start: NEW_BALL, locked: ["seam"], maxSpeed: 120 },
];
const TOLERANCE = 5;
let round = null; // null = free play

function drawTarget(ctx) {
  const y = 150 - ROUNDS[round].target * PIXELS_PER_CM;
  ctx.fillStyle = "rgba(255, 207, 51, 0.8)";
  ctx.fillRect(END_X - 8, y - TOLERANCE * PIXELS_PER_CM, 16, TOLERANCE * 2 * PIXELS_PER_CM);
}

function applyRound() {
  const rules = round === null ? { locked: [], maxSpeed: 160 } : ROUNDS[round];
  $("speed").max = rules.maxSpeed;
  [...SLIDERS, "seam"].forEach((id) => ($(id).disabled = rules.locked.includes(id)));
  $("air").hidden = round !== null;
  $("bowl").hidden = round === null;
  $("startChallenge").hidden = round !== null;
  // Move the pitch and sliders next to the challenge while it is running
  const controls = document.querySelector(".controls");
  if (round === null) {
    document.querySelector(".views").append($("pitch"));
    $("swingLabel").after(controls);
    $("roundText").textContent = "";
  } else {
    $("challengeSlot").append($("pitch"), controls);
    $("roundText").textContent = TEXT.rounds[round];
  }
  setBall(round === null ? NEW_BALL : ROUNDS[round].start);
}

function bowl() {
  const ball = readBall();
  const ctx = $("pitch").getContext("2d");
  const inputs = [...SLIDERS, "seam", "bowl"].map($);
  const before = inputs.map((el) => el.disabled);
  inputs.forEach((el) => (el.disabled = true));
  $("challengeResult").textContent = "";
  animate(
    (t) => {
      clearPitch(ctx);
      drawTarget(ctx);
      drawPath(ctx, ball, t);
    },
    () => {
      const unlock = () => inputs.forEach((el, i) => (el.disabled = before[i]));
      if (Math.abs(sideways(ball) - ROUNDS[round].target) > TOLERANCE) {
        $("challengeResult").textContent = TEXT.miss;
        unlock();
        return;
      }
      const last = round === ROUNDS.length - 1;
      $("challengeResult").textContent = last ? TEXT.finished : TEXT.hit;
      // Pause so they can see the ball on the target
      setTimeout(() => {
        unlock();
        round = last ? null : round + 1;
        applyRound();
      }, 1200);
    }
  );
}

// ---------- Start ----------
SLIDERS.forEach((id) => $(id).addEventListener("input", update));
$("seam").addEventListener("click", () => { seamUp = !seamUp; update(); });
$("newBall").addEventListener("click", () => setBall(NEW_BALL));
$("oldBall").addEventListener("click", () => setBall(OLD_BALL));
$("guessSame").addEventListener("click", () => guess(TEXT.guessWrong));
$("guessOpposite").addEventListener("click", () => guess(TEXT.guessRight));
$("startChallenge").addEventListener("click", () => {
  round = 0;
  $("challengeResult").textContent = "";
  applyRound();
});
$("bowl").addEventListener("click", bowl);
clearPitch($("guessPitch").getContext("2d"));
update();
