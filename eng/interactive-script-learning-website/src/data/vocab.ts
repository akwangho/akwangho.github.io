export type Vocab = { en: string; zh: string; emoji: string; ex: string; exZh: string };
const v = (en: string, zh: string, emoji: string, ex: string, exZh: string): Vocab => ({ en, zh, emoji, ex, exZh });

export const groups: { name: string; icon: string; color: string; words: Vocab[] }[] = [
  {
    name: "好吃食物", icon: "🥦", color: "bg-lime-200",
    words: [
      v("broccoli", "綠花椰菜", "🥦", "Eat that green broccoli!", "把那顆綠花椰菜吃掉！"),
      v("carrot", "紅蘿蔔", "🥕", "Carrots are on my plate.", "紅蘿蔔在我的盤子上。"),
      v("corn", "玉米", "🌽", "Corn on my plate!", "玉米在我的盤子上！"),
      v("vegetable", "蔬菜", "🥬", "I hate vegetables!", "我討厭蔬菜！"),
      v("fried chicken", "炸雞", "🍗", "Can we eat fried chicken?", "我們可以吃炸雞嗎？"),
      v("ice cream", "冰淇淋", "🍦", "I love ice cream.", "我愛冰淇淋。"),
      v("rice", "米飯", "🍚", "This rice is sweet and warm.", "這飯又甜又溫熱。"),
      v("soup", "湯", "🍲", "My vegetable soup is yummy.", "我的蔬菜湯很好喝。"),
    ],
  },
  {
    name: "教室物品", icon: "🏫", color: "bg-sky-200",
    words: [
      v("lunch box", "便當盒", "🍱", "Their lunch boxes are full.", "他們的便當盒是滿的。"),
      v("plate", "盤子", "🍽️", "Show me your plates!", "給我看你們的盤子！"),
      v("bowl", "碗", "🥣", "A second bowl, please!", "請再給我第二碗！"),
      v("spoon", "湯匙", "🥄", "Pick up your spoons!", "拿起你們的湯匙！"),
      v("chopsticks", "筷子", "🥢", "Pick up your chopsticks!", "拿起你們的筷子！"),
      v("bucket", "桶子", "🪣", "Dump it into the bucket.", "把它倒進桶子。"),
      v("clock", "時鐘", "🕛", "Look at the clock!", "看時鐘！"),
      v("chair", "椅子", "🪑", "I will eat the chairs!", "我要吃掉椅子！"),
    ],
  },
  {
    name: "動作", icon: "🏃", color: "bg-orange-200",
    words: [
      v("eat", "吃", "😋", "Eat what you take!", "拿了就要吃完！"),
      v("finish", "吃完；完成", "✅", "Finish your food.", "把食物吃完。"),
      v("waste", "浪費", "🗑️", "Never waste food.", "絕不浪費食物。"),
      v("dump", "倒掉", "🚮", "Dump our food.", "倒掉我們的食物。"),
      v("tiptoe", "踮腳走", "🩰", "Let's tiptoe to the back.", "我們踮腳走到後面。"),
      v("chew", "咀嚼", "😬", "Stop chewing so loudly!", "不要嚼那麼大聲！"),
      v("shrink", "縮小", "🤏", "I am shrinking!", "我在縮小！"),
      v("defeat", "打敗", "⚔️", "Let's defeat this monster!", "我們打敗這隻怪獸！"),
    ],
  },
  {
    name: "形容詞", icon: "🌈", color: "bg-pink-200",
    words: [
      v("delicious", "美味的", "🤤", "Everything is delicious!", "每樣都好好吃！"),
      v("full", "滿的；飽的", "🤰", "My tummy is full.", "我的肚子飽了。"),
      v("empty", "空的", "🫙", "Empty plates!", "空盤子！"),
      v("giant", "巨大的", "🐘", "A giant green monster!", "一隻巨大的綠色怪獸！"),
      v("tiny", "極小的", "🐜", "As tiny as an ant.", "跟螞蟻一樣小。"),
      v("smelly", "臭臭的", "🤢", "You smelly monster!", "你這臭怪獸！"),
      v("strict", "嚴格的", "🧐", "She is very strict.", "她很嚴格。"),
      v("brave", "勇敢的", "🦸", "Be brave!", "勇敢一點！"),
    ],
  },
  {
    name: "角色名詞", icon: "👾", color: "bg-violet-200",
    words: [
      v("monster", "怪獸", "👾", "The monster is gone!", "怪獸不見了！"),
      v("leftover", "剩菜", "🥡", "No leftovers anywhere!", "到處都沒剩菜！"),
      v("captain", "隊長", "🎖️", "Yes, Captain Mia!", "是的，Mia 隊長！"),
      v("farmer", "農夫", "🧑‍🌾", "Think about the farmers.", "想想農夫們。"),
      v("belly", "肚子", "🫃", "His belly is huge!", "他的肚子超大！"),
      v("robot", "機器人", "🤖", "Did you see that robot?", "你有看到那機器人嗎？"),
      v("hero", "英雄", "🏅", "It's your turn to be a hero.", "輪到你當英雄了。"),
      v("victory", "勝利", "🏆", "Victory cheer!", "勝利歡呼！"),
    ],
  },
];

export const allVocab = groups.flatMap((g) => g.words);
