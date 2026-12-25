const btnColors = ["green", "red", "yellow", "blue"];
const keys = { q: "green", w: "red", a: "yellow", s: "blue" };
const stepTime = 500; // time between two lights of the pattern
const lightTime = 300; // how long a light stays on

let userPattern = [];
let gamePattern = [];
let level = 0;
let gameStarted = false;
let padsLocked = false; // true while the pattern plays and between levels
let highScore = Number(load("simon-high-score")) || 0;
let soundOn = load("simon-sound") !== "off";

const sounds = {};
[...btnColors, "wrong"].forEach((name) => {
  sounds[name] = new Audio("./sounds/" + name + ".mp3");
  sounds[name].preload = "auto";
});

$("#high-score span").text(highScore);
$("#sound").attr("aria-pressed", String(soundOn));

$(".btn").on("click", function () {
  pressPad(this.id);
});

$("#hub").on("click", function () {
  if (!gameStarted && !padsLocked) {
    startGame();
  }
});

$("#sound").on("click", function () {
  soundOn = !soundOn;
  $(this).attr("aria-pressed", String(soundOn));
  save("simon-sound", soundOn ? "on" : "off");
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
  nextLevel();
}

function nextLevel() {
  level++;
  userPattern = [];
  padsLocked = true;
  gamePattern.push(btnColors[Math.floor(Math.random() * 4)]);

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
      $("#level-title").text("Nice!");
      setTimeout(nextLevel, 700);
    }
  }
}

function gameOver() {
  const cleared = level - 1;
  const missed = gamePattern[userPattern.length];

  gameStarted = false;
  padsLocked = true;
  playSound("wrong");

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
  const audio = sounds[name].cloneNode(); // a copy, so quick repeats can overlap
  audio.volume = 0.3;
  audio.play().catch(() => {}); // the game still works if the browser blocks sound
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
