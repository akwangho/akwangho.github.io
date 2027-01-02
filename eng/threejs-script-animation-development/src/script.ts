export type Who = "leo" | "sam" | "mia" | "monster" | "n1" | "n2" | "all";
export type Spot = [number, number, number]; // x, z, facing
export type Mood = "day" | "alarm" | "spooky" | "battle" | "party";
export type Music = "sneaky" | "chant" | "scary" | "battle" | "happy" | "funk" | "london" | "none";

export interface Stage {
  leo: Spot;
  sam: Spot;
  mia: Spot;
  monster: number;
  mpos: [number, number];
  lunch: "desk" | "held" | "dumped";
  leoFood: number;
  samFood: number;
  mood: Mood;
  music: Music;
  spoons: boolean;
  tiptoe: boolean;
}

export interface Line {
  id: number;
  kind: "title" | "scene" | "heading" | "line" | "end";
  speaker: string; // exactly as printed in the script
  who: Who[];
  text: string;
  scene: number;
  shot?: string;
  acts?: Partial<Record<Who, string>>;
  fx?: string[];
  tune?: "bridge1" | "bridge2" | "bridge3";
  stage: Stage;
}

const initial: Stage = {
  leo: [-1.4, 0.7, 0],
  sam: [1.4, 0.7, 0],
  mia: [-4.6, -3.4, 0.3],
  monster: 0,
  mpos: [6.2, -3.9],
  lunch: "desk",
  leoFood: 1,
  samFood: 1,
  mood: "day",
  music: "sneaky",
  spoons: false,
  tiptoe: false,
};

type Opts = {
  shot?: string;
  acts?: Line["acts"];
  fx?: string[];
  set?: Partial<Stage>;
  tune?: Line["tune"];
};

const lines: Line[] = [];
let state = initial;
let scene = 0;

function push(kind: Line["kind"], speaker: string, text: string, o: Opts = {}) {
  state = { ...state, ...o.set };
  const map: Record<string, Who> = { Leo: "leo", Sam: "sam", Mia: "mia", Monster: "monster", N1: "n1", N2: "n2", ALL: "all" };
  const who = speaker.split("&").map((s) => map[s.trim()]).filter(Boolean);
  lines.push({ id: lines.length, kind, speaker, who, text, scene, shot: o.shot, acts: o.acts, fx: o.fx, tune: o.tune, stage: state });
}
const L = (speaker: string, text: string, o?: Opts) => push("line", speaker, text, o);
const H = (text: string, o?: Opts) => push("heading", "", text, o);
const S = (text: string, o?: Opts) => {
  scene++;
  push("scene", "", text, o);
};

push("title", "", "Attack of the Leftover Monster!", { shot: "title" });

// ───────── Scene 1 ─────────
S("Scene 1: The Sneaky Plan", { shot: "wide" });
L("ALL", "Tick-tock, tick-tock, tick-tock...", { shot: "clock", fx: ["ticktock"], acts: { all: "sway" } });
L("N1", "It is twelve-thirty on a sunny Tuesday in Class 503. Lunchtime is almost over, and everyone is cleaning up their desks.", { shot: "n1", acts: { n1: "point", all: "clean" } });
L("N2", "Well, almost everyone! Look at Leo and Sam. Their lunch boxes are still completely full!", { shot: "plates", acts: { n2: "point", leo: "sad", sam: "sad" }, fx: ["sparkfull"] });
H("【Chant 1: Picky Eater Blues】（2-2-3 拍子）", { shot: "duo", set: { music: "chant" } });
L("Leo", "Broccoli, carrots, corn on my plate!", { shot: "leo", acts: { leo: "point" }, fx: ["veggies"] });
L("Leo & Sam", "Green food, orange food—WAIT, WAIT, WAIT!", { shot: "duo", acts: { leo: "stop", sam: "stop" }, fx: ["wait"] });
L("ALL", "Tick-tock, tick-tock, time to eat!", { shot: "wide", acts: { all: "clap" }, fx: ["ticktock"] });
L("Leo", "Ugh! I hate vegetables! Why can't we just eat fried chicken and ice cream every day?", { shot: "leo", acts: { leo: "shrug" }, fx: ["dream"], set: { music: "sneaky" } });
L("Sam", "Blah, blah, blah... Hey, Leo! Did you see that cool robot in my video game last night?", { shot: "sam", acts: { sam: "wave" }, fx: ["robot"] });
L("ALL", "Beep, boop, beep, boop!", { shot: "sam", acts: { all: "robot" }, fx: ["robot", "beep"] });
L("Sam", "It went boom.", { shot: "sam", acts: { sam: "flex" }, fx: ["robot"] });
L("ALL", "BOOM", { shot: "wide", fx: ["boom"], acts: { all: "cheer" } });
L("Sam", "It went crash", { shot: "sam", acts: { sam: "flex" }, fx: ["robot"] });
L("ALL", "CRASH", { shot: "wide", fx: ["crash"], acts: { all: "cheer" } });
L("Sam", "It went bang!", { shot: "sam", acts: { sam: "cheer" }, fx: ["robot"] });
L("ALL", "Bang, bang, BANG!", { shot: "wide", fx: ["bang"], acts: { all: "cheer" } });
L("Leo", "Shhh! Forget about your robot, Sam! Look at the clock! If we don't finish our lunch in two minutes, we can't go out to play!", { shot: "leoClock", acts: { leo: "shh", sam: "idle" }, fx: ["shh"] });
L("Sam", "Oh, no! What should we do? And look! Mia is walking this way! She is the strict \"Clean-Plate Captain\"!", { shot: "miaWide", acts: { sam: "scared", leo: "scared" }, set: { mia: [-3.4, 1.4, 0.9] } });
L("ALL", "Wee-oo! Wee-oo! Wee-oo!", { shot: "wide", fx: ["siren"], acts: { all: "sway", leo: "scared", sam: "scared" }, set: { mood: "alarm" } });
L("Mia", "Stop right there, you two! Every Tuesday, you are the last ones to finish! Show me your plates right now!", { shot: "mia", acts: { mia: "stop", leo: "scared", sam: "scared" }, set: { mood: "day", mia: [-3, 1.5, 1.2] } });
L("Leo", "Ha-ha-ha... Good afternoon, Captain Mia! Everything is super delicious today! We are almost done!", { shot: "three", acts: { leo: "wave", sam: "nod" }, fx: ["sweat"] });
L("Mia", "Really? I hope you are telling the truth. Remember our class rule: Finish your food and never waste a single bite!", { shot: "mia", acts: { mia: "point" }, fx: ["rule1"] });
L("N1", "Mia turns around and walks back to the front of the classroom to check the soup pot.", { shot: "pot", set: { mia: [-5.3, -3.3, -0.9] }, fx: ["steam"] });
L("Leo", "Hehe... That was close! Quick, Sam! Nobody is looking! Let's tiptoe to the back and dump our food into the leftover bucket!", { shot: "duo", acts: { leo: "sneak", sam: "nod" }, set: { mia: [-6, -3.6, -2.6] } });

// ───────── Scene 2 ─────────
S("Scene 2: The Monster Wakes Up", { shot: "bucket", set: { music: "sneaky" } });
L("N2", "Leo and Sam hold their heavy lunch boxes. They walk slowly and quietly to the big green bucket in the corner.", { shot: "follow", set: { lunch: "held", tiptoe: true, leo: [4.1, -3.3, 1.75], sam: [5.3, -2.1, 2.6] } });
L("ALL", "Tip-toe, tip-toe, tip-toe...", { shot: "follow", acts: { all: "sneak" }, fx: ["tiptoe"] });
L("Leo & Sam", "One, two, three—DUMP! SPLASH!", { shot: "bucket", acts: { leo: "dump", sam: "dump" }, fx: ["splash"], set: { lunch: "dumped", tiptoe: false, leoFood: 0, samFood: 0, music: "none" } });
L("ALL", "Rumble, rumble, rumble... BOOM!", { shot: "bucket", fx: ["rumble"], set: { mood: "spooky", music: "scary" } });
L("Monster", "BUUUUUUURP! Oh, yeah! Finally, I am awake! Yummy, yummy wasted rice! Delicious, cold broccoli! Thank you for feeding me!", { shot: "monster", acts: { monster: "burp", leo: "scared", sam: "scared" }, fx: ["burp", "stink"], set: { monster: 1.05, leo: [2.9, -1.6, 1.9], sam: [3.3, 0.1, 2.3] } });
L("Leo & Sam", "AHHHHH! Help! There is a giant green monster in the trash bucket!", { shot: "faceoff", acts: { leo: "scared", sam: "scared", monster: "laugh" }, fx: ["ahh"], set: { leo: [0.4, 1.3, 2.1], sam: [1.9, 2.2, 2.4] } });
L("Monster", "Ha-ha-ha! I am the Leftover Monster! Every time kids throw away their lunch, I grow bigger, stronger, and smellier!", { shot: "monster", acts: { monster: "laugh" }, fx: ["grow", "stink"], set: { monster: 1.5, mpos: [4.8, -3] } });
L("N1", "Oh, no! Look at the monster! He is as tall as the whiteboard now, and his belly is huge!", { shot: "tall", acts: { monster: "belly", n1: "scared" }, fx: ["grow"], set: { monster: 2.05, mpos: [3.9, -3.1] } });
L("Monster", "Thank you, Leo! Thank you, Sam! You waste so much food every day. Now I am ready to eat all the desks and chairs in Class 503!", { shot: "monster", acts: { monster: "roar", all: "scared", leo: "scared", sam: "scared" }, fx: ["shake", "stink"] });
L("ALL", "GASP!", { shot: "class", acts: { all: "scared" }, fx: ["gasp"] });
L("Mia", "Stop right there, you smelly monster! Class 503, don't be afraid! Look at the monster's belly—when kids eat their food, he loses his power and gets smaller!", { shot: "miaMonster", acts: { mia: "point", monster: "belly" }, fx: ["bellyring"], set: { mia: [-1.2, -0.9, 1.9], mood: "battle", music: "battle" } });

// ───────── Scene 3 ─────────
S("Scene 3: The Battle of the Clean Plates", { shot: "wide", set: { lunch: "desk", leoFood: 1, samFood: 1, leo: [-1.4, 0.7, 0], sam: [1.4, 0.7, 0], mia: [-3.3, 0.6, 0.5] } });
L("Mia", "Everyone, pick up your spoons and chopsticks! Let's defeat this monster together! Ready, set, ATTACK!", { shot: "wide", acts: { mia: "cheer", all: "cheer" }, fx: ["attack"], set: { spoons: true } });
L("ALL", "YES, CAPTAIN MIA!", { shot: "class", acts: { all: "cheer" }, fx: ["yes"] });
L("Mia", "Sam! You are up first! Put down your toys, stop talking about video games, and start eating your lunch right now!", { shot: "mia", acts: { mia: "point", sam: "nod" } });
L("Sam", "Munch, munch, munch! Hey, this rice is actually really sweet and warm! I can't stop eating! Munch, munch, munch!", { shot: "sam", acts: { sam: "eat" }, fx: ["munch", "hearts"], set: { samFood: 0.35 } });
L("Monster", "Ouch! Stop it! Stop chewing so loudly! My power is going down! I am shrinking!", { shot: "monster", acts: { monster: "hurt", sam: "eat" }, fx: ["shrink"], set: { monster: 1.6 } });
L("ALL", "Pssssssssshhhhhh—!", { shot: "tall", acts: { monster: "hurt", all: "cheer" }, fx: ["deflate"], set: { monster: 1.35 } });
L("Mia", "Way to go, Sam! Now, Leo! The monster is still as big as a bear! It is your turn to be a hero! Eat that green broccoli!", { shot: "miaMonster", acts: { mia: "point", sam: "cheer" }, fx: ["bear"] });
L("Leo", "Me?! Why me?! That broccoli looks like a scary green tree! I don't want to eat it!", { shot: "leo", acts: { leo: "scared" }, fx: ["tree"] });
L("Monster", "Yes, Leo! Listen to me! Vegetables are yucky! Throw them in the bucket and make me strong again!", { shot: "monster", acts: { monster: "talk", leo: "think" }, fx: ["yucky"], set: { mood: "spooky" } });
L("Mia", "Don't listen to him, Leo! Think about the farmers who worked hard under the hot sun to grow this food! Be brave! You can do it!", { shot: "mia", acts: { mia: "cheer", leo: "think" }, fx: ["farmer"], set: { mood: "battle" } });
L("Leo", "Okay, Captain Mia! For Class 503... and for the farmers! Here I go! One, two, three...", { shot: "leo", acts: { leo: "flex" }, fx: ["hero"] });
L("ALL", "CRUNCH! CRUNCH! CRUNCH!", { shot: "duo", acts: { leo: "eat", sam: "eat", all: "eat", monster: "hurt" }, fx: ["crunch"], set: { leoFood: 0.3, samFood: 0.15, monster: 1.05 } });
H("【Song 1: The Monster Is Falling Down】（《London Bridge Is Falling Down》）", { shot: "wide", set: { music: "london", mood: "party" } });
L("ALL", "(clap) The monster is falling down, falling down, falling down!", { shot: "class", tune: "bridge1", acts: { all: "clap", leo: "clap", sam: "clap", mia: "clap", monster: "hurt" }, fx: ["notes"], set: { monster: 0.9 } });
L("ALL", "The monster is falling down, bye-bye monster!", { shot: "wide", tune: "bridge2", acts: { all: "wave", leo: "wave", sam: "wave", mia: "wave", monster: "panic" }, fx: ["notes"], set: { monster: 0.72 } });
L("Monster", "Oh no, I am shrinking fast, shrinking fast, shrinking fast!", { shot: "monster", tune: "bridge3", acts: { monster: "panic", all: "dance" }, fx: ["shrink", "notes"], set: { monster: 0.52 } });

// ───────── Scene 4 ─────────
S("Scene 4: Victory and a Funny Twist", { shot: "wide", set: { music: "happy", mood: "day" } });
L("Leo", "Hey... Wait a minute! Why didn't anyone tell me?! This green broccoli is sweet, juicy, and DELICIOUS!", { shot: "leo", acts: { leo: "eat" }, fx: ["hearts", "sparkle"], set: { leoFood: 0 } });
L("Sam", "Slurp! My vegetable soup is super yummy, too! Look at our lunch boxes, Mia—they are completely empty and shining clean!", { shot: "plates", acts: { sam: "point", leo: "cheer" }, fx: ["slurp", "sparkle"], set: { samFood: 0, mia: [-3, 1.5, 1.2] } });
L("Monster", "Nooooo! Empty plates! Clean bowls! No leftovers anywhere! I am shrinking! Now I am as tiny as an ant! I have to get out of here! Bye-bye!", { shot: "tiny", acts: { monster: "panic" }, fx: ["shrink", "ant"], set: { monster: 0.14, mpos: [3.2, 1.6] } });
L("ALL", "Zoooooop—POP!", { shot: "tiny", acts: { all: "cheer" }, fx: ["pop"], set: { monster: 0 } });
L("Mia", "Hooray! The Leftover Monster is gone! Great job, Class 503! We saved our classroom!", { shot: "wide", acts: { mia: "cheer", all: "cheer", leo: "cheer", sam: "cheer" }, fx: ["confetti", "hooray"], set: { mood: "party", spoons: false } });
L("N1", "From that day on, nobody in Class 503 ever wasted food again.", { shot: "n1", acts: { n1: "wave" }, fx: ["sparkle"], set: { mood: "day" } });
L("N2", "Every student learned the golden rule of lunchtime: Take what you need, and eat what you take!", { shot: "board", acts: { n2: "point" }, fx: ["rule2"] });
H("【Song 2: Yummy Feeling!】（《Can't Stop the Feeling!》）", { shot: "wide", set: { music: "funk", mood: "party" } });
L("Sam & Leo", "(sing) I got this yummy feeling inside my tummy!", { shot: "duo", acts: { leo: "dance", sam: "dance", all: "sway", mia: "sway" }, fx: ["notes", "hearts"] });
L("ALL", "(clap) So just eat, eat, eat! Clean your plate, plate, plate!", { shot: "wide", acts: { all: "clap", leo: "dance", sam: "dance", mia: "clap" }, fx: ["notes", "confetti"] });
L("ALL", "No more waste, no more waste, Class 503 is GREAT!", { shot: "class", acts: { all: "dance", leo: "dance", sam: "dance", mia: "dance" }, fx: ["notes", "fireworks"] });
L("Sam", "My tummy is full, I have lots of energy, and we still have ten minutes to go outside and play!", { shot: "sam", acts: { sam: "flex" }, fx: ["energy"], set: { music: "happy", mood: "day" } });
L("Leo", "Um... Excuse me, Captain Mia? I have a very important question!", { shot: "leo", acts: { leo: "raise" }, fx: ["question"] });
L("Mia", "Yes, Leo? What is it?", { shot: "mia", acts: { mia: "think" } });
L("Leo", "Can I have a second bowl of broccoli, please?!", { shot: "leo", acts: { leo: "cheer", sam: "scared", mia: "cheer" }, fx: ["bowl"] });
H("【Chant 2: Victory Cheer】", { shot: "wide", set: { music: "chant", mood: "party" } });
L("N1 & N2", "Who won the battle?", { shot: "narrators", acts: { n1: "raise", n2: "raise" }, fx: ["question"] });
L("ALL", "Class 503! Clean plates, happy earth! Thank you!", { shot: "finale", acts: { all: "cheer", leo: "cheer", sam: "cheer", mia: "cheer", n1: "cheer", n2: "cheer" }, fx: ["earth", "confetti", "fireworks"] });
push("end", "", "Draw a picture about this script.", { shot: "finale", set: { music: "happy" } });

export const LINES = lines;
export const SCENES = [
  { label: "開場", index: 0 },
  ...lines.map((l, index) => ({ l, index })).filter((x) => x.l.kind === "scene").map((x) => ({ label: x.l.text, index: x.index })),
  { label: "畫畫時間", index: lines.length - 1 },
];
