const btnColors = ["green", "red", "yellow", "blue"];
const keys = { a: "green", s: "red", d: "yellow", f: "blue" };
const stepTime = 500; // time between two lights of the pattern
const lightTime = 300; // how long a light stays on

let userPattern = [];
let gamePattern = [];
let level = 0;
let gameStarted = false;
let padsLocked = false; // true while the pattern plays and between levels
let highScore = Number(load("simon-high-score")) || 0;
let soundOn = load("simon-sound") !== "off";

// Background effects stay silent while the pattern plays, so its notes are clear
hero.onSound = (name) => {
  if (soundOn && !(gameStarted && padsLocked)) sfx.playSoft(name);
};

$("#high-score span").text(highScore);
$("#sound").attr("aria-pressed", String(soundOn));

$(".btn").on("click", function () {
  pressPad(this.id);
});

$("#hub").on("click", play);

function play() {
  if (!gameStarted && !padsLocked) {
    startGame();
  }
}

$("#sound").on("click", function () {
  soundOn = !soundOn;
  $(this).attr("aria-pressed", String(soundOn));
  save("simon-sound", soundOn ? "on" : "off");
});

// Space always means play, even if a pad still has the focus from an earlier click.
// The sound button keeps its normal behaviour.
$(document).on("keydown keyup", function (e) {
  if (e.key !== " " || $(e.target).closest("#sound").length) return;
  e.preventDefault();
  if (e.type === "keydown" && !e.repeat) play();
});

$(document).on("keydown", function (e) {
  const color = keys[e.key.toLowerCase()];
  if (color && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) {
    pressPad(color);
  }
});

function startGame() {
  gameStarted = true;
  level = 0;
  gamePattern = [];
  $("body").addClass("playing");
  $(".btn").removeClass("missed");
  $("#high-score").removeClass("new-best");
  hero.reset();
  playSound("start");
  nextLevel();
}

function nextLevel() {
  level++;
  userPattern = [];
  padsLocked = true;
  gamePattern.push(btnColors[Math.floor(Math.random() * 4)]);

  if (level === 5 || level === 10 || level === 20) hero.calm();

  $("#hub-text").text(level);
  $("#hub").attr("aria-label", "Level " + level);
  $("#level-title").text("Watch closely");
  $("#steps").html("<i></i>".repeat(level));

  gamePattern.forEach((color, i) => {
    setTimeout(() => {
      lightPad(color, lightTime);
      playSound(color);
    }, stepTime * (i + 1));
  });

  // The player's turn starts once the last light has gone out
  setTimeout(() => {
    padsLocked = false;
    $("#level-title").text("Your turn");
  }, stepTime * gamePattern.length + lightTime);
}

// Outside a game the pads still light up and play, just for fun
function pressPad(color) {
  if (padsLocked) return;

  if (gameStarted && color !== gamePattern[userPattern.length]) {
    gameOver();
    return;
  }

  lightPad(color, 180);
  playSound(color);

  if (gameStarted) {
    userPattern.push(color);
    $("#steps i").eq(userPattern.length - 1).addClass("done");

    if (userPattern.length === gamePattern.length) {
      padsLocked = true;
      setTimeout(nextLevel, celebrate(level));
    }
  }
}

// Reacts to a cleared level and returns how long to wait before the next one
function celebrate(score) {
  if (score === 5) {
    hero.wow();
    playSound("wow");
    $("#level-title").text("5! Wow!");
    return 2200;
  }
  if (score === 10) {
    hero.cheer();
    playSound("cheer");
    $("#level-title").text("10! Simon says good job!");
    return 2800;
  }
  if (score === 20) {
    hero.watch();
    playSound("cheer");
    $("#level-title").text("20! Simon is watching you now");
    return 3600;
  }
  playSound("round");
  $("#level-title").text("Nice!");
  return 700;
}

function gameOver() {
  const cleared = level - 1;
  const missed = gamePattern[userPattern.length];

  gameStarted = false;
  padsLocked = true;
  playSound("wrong");
  hero.lose();

  $("body").removeClass("playing").addClass("game-over");
  $("#" + missed).addClass("missed");
  $("#hub-text").text("Again");
  $("#hub").removeAttr("aria-label");
  $("#steps").empty();

  if (cleared > highScore) {
    highScore = cleared;
    save("simon-high-score", highScore);
    $("#high-score").addClass("new-best").find("span").text(highScore);
    $("#level-title").text("New best! It was " + missed);
  } else {
    $("#level-title").text("Game over! It was " + missed);
  }

  setTimeout(() => {
    $("body").removeClass("game-over");
    $(".btn").removeClass("missed");
    padsLocked = false;
  }, 1200);
}

let lightTimer;

function lightPad(color, time) {
  clearTimeout(lightTimer);
  $(".btn").removeClass("pressed");
  $("#" + color).addClass("pressed");
  $("body").attr("data-lit", color);

  lightTimer = setTimeout(() => {
    $("#" + color).removeClass("pressed");
    $("body").removeAttr("data-lit");
  }, time);
}

function playSound(name) {
  if (!soundOn) return;
  sfx.play(name);
}

// Storage can be switched off in the browser, so never let it break the game
function load(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function save(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {}
}

// index.html?preview=5, 10 or 20 shows Simon's visits without playing that far
const preview = new URLSearchParams(location.search).get("preview");
if (preview === "5") setTimeout(hero.wow, 800);
if (preview === "10") setTimeout(hero.cheer, 800);
if (preview === "20") setTimeout(hero.watch, 800);
